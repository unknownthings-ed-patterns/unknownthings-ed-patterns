import { Element, ElementContent, Root, RootContent } from "hast"
import { toString } from "hast-util-to-string"
import { QuartzTransformerPlugin } from "../types"
// @ts-ignore
import foldScript from "../../components/scripts/fold.inline"

/**
 * 長いパタンページで、文献による裏づけを折りたたむ（2026-12-23 岩井の依頼）。
 * 原稿（Markdown）は変えず、公開ページの HTML だけで畳む。
 *
 * - 対象：パタン/ のうち、図を除いた本文が minChars を超えるページ
 * - 畳むもの：「研究の裏づけ」「Pattern Connection」の節と、節の外で「研究の裏づけ」「研究からの補足」で始まる引用枠
 * - 畳まないもの：見出し（目次とリンクの行き先）、岩井の名が出るまとまり、図を含むまとまり
 */
interface Options {
  minChars: number
  minFoldChars: number
}

const defaultOptions: Options = { minChars: 8000, minFoldChars: 300 }

const isElement = (n: RootContent | undefined): n is Element => n?.type === "element"
const headingDepth = (n: RootContent) =>
  isElement(n) && /^h[1-6]$/.test(n.tagName) ? Number(n.tagName[1]) : 0
const isPre = (n: RootContent) =>
  isElement(n) && (n.tagName === "pre" || (n.tagName === "figure" && hasPre(n)))
const hasPre = (n: RootContent): boolean =>
  isElement(n) && (n.tagName === "pre" || n.children.some((c) => hasPre(c as RootContent)))
const textLength = (nodes: RootContent[]) =>
  nodes.reduce(
    (sum, n) => (isElement(n) && !isPre(n) ? sum + toString(n).replace(/\s/g, "").length : sum),
    0,
  )

/** 「**見出し代わりの太字**」だけの段落 */
const isBoldTitle = (n: RootContent) => {
  if (!isElement(n) || n.tagName !== "p") return false
  const kids = n.children.filter((c) => !(c.type === "text" && c.value.trim() === ""))
  return kids.length === 1 && kids[0].type === "element" && kids[0].tagName === "strong"
}

const isResearchQuote = (n: RootContent) =>
  isElement(n) &&
  n.tagName === "blockquote" &&
  /^(研究の裏づけ|研究からの補足)/.test(toString(n).trim())

function details(label: string, nodes: RootContent[]): Element {
  const chars = Math.max(100, Math.round(textLength(nodes) / 100) * 100)
  return {
    type: "element",
    tagName: "details",
    properties: { className: ["evidence-fold"] },
    children: [
      {
        type: "element",
        tagName: "summary",
        properties: {},
        children: [{ type: "text", value: `${label}（約${chars.toLocaleString("en-US")}字）` }],
      },
      ...(nodes as ElementContent[]),
    ],
  }
}

/** 節の中身をまとまりに分け、畳んでよいものだけを続きごとに畳む */
function foldSection(body: RootContent[], label: string, minFoldChars: number): RootContent[] {
  const units: RootContent[][] = [[]]
  let underHeading = false
  for (const node of body) {
    if (headingDepth(node) > 0) {
      underHeading = true
      units.push([])
    } else if (!underHeading && isBoldTitle(node)) {
      units.push([])
    }
    units[units.length - 1].push(node)
  }

  const out: RootContent[] = []
  let run: RootContent[] = []
  const flush = () => {
    if (textLength(run) >= minFoldChars) out.push(details(label, run))
    else out.push(...run)
    run = []
  }
  for (const unit of units) {
    const keep = unit.some((n) => hasPre(n) || (isElement(n) && toString(n).includes("岩井")))
    if (keep) {
      flush()
      out.push(...unit)
    } else {
      run.push(...unit)
    }
  }
  flush()
  return out
}

export const FoldEvidence: QuartzTransformerPlugin<Partial<Options>> = (userOpts) => {
  const opts = { ...defaultOptions, ...userOpts }
  return {
    name: "FoldEvidence",
    htmlPlugins() {
      return [
        () => (tree: Root, file) => {
          if (!file.data.slug?.startsWith("パタン/")) return
          const nodes = tree.children as RootContent[]
          if (textLength(nodes) <= opts.minChars) return

          const out: RootContent[] = []
          let i = 0
          while (i < nodes.length) {
            const node = nodes[i]
            const depth = headingDepth(node)
            const title = depth > 0 ? toString(node as Element).trim() : ""
            const label =
              depth >= 2 && /^研究の裏づけ/.test(title)
                ? "研究の裏づけを読む"
                : depth === 2 && /^\[?Pattern Connection/.test(title)
                  ? "文献とのつながりを読む"
                  : undefined
            if (label) {
              let end = i + 1
              while (end < nodes.length) {
                const d = headingDepth(nodes[end])
                if (d > 0 && d <= depth) break
                end++
              }
              out.push(node, ...foldSection(nodes.slice(i + 1, end), label, opts.minFoldChars))
              i = end
            } else if (isResearchQuote(node)) {
              let end = i + 1
              while (
                end < nodes.length &&
                (isResearchQuote(nodes[end]) || nodes[end].type === "text")
              )
                end++
              out.push(...foldSection(nodes.slice(i, end), "研究の裏づけを読む", opts.minFoldChars))
              i = end
            } else {
              out.push(node)
              i++
            }
          }
          tree.children = out
        },
      ]
    },
    externalResources() {
      return {
        js: [{ script: foldScript, loadTime: "afterDOMReady", contentType: "inline" }],
      }
    },
  }
}
