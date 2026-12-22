import remarkCjkFriendly from "remark-cjk-friendly"
import { QuartzTransformerPlugin } from "../types"

/**
 * 「**自己決定理論（SDT）**は」のように、閉じ括弧で終わる太字の直後に
 * 日本語が続くと CommonMark では太字にならず ** がそのまま表示される。その対策。
 */
export const CjkFriendlyEmphasis: QuartzTransformerPlugin = () => ({
  name: "CjkFriendlyEmphasis",
  markdownPlugins() {
    return [remarkCjkFriendly]
  },
})
