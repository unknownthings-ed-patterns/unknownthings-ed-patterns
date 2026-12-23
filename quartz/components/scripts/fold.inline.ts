// 折りたたみの中の見出しへ飛ぶとき、先に開く（目次・ページ内リンク・別ページからのリンク）
function reveal(hash: string): HTMLElement | null {
  if (hash.length < 2) return null
  let id = hash.slice(1)
  try {
    id = decodeURIComponent(id)
  } catch {}
  const target = document.getElementById(id)
  let opened = false
  let fold = target?.closest<HTMLDetailsElement>("details.evidence-fold")
  while (fold) {
    opened ||= !fold.open
    fold.open = true
    fold = fold.parentElement?.closest<HTMLDetailsElement>("details.evidence-fold")
  }
  return opened ? target : null
}

// 画面遷移の処理（window の click）より先に、document で受けて開く
function revealOnClick(e: MouseEvent) {
  const a = (e.target as Element | null)?.closest?.("a")
  if (a && a.pathname === window.location.pathname) reveal(a.hash)
}

let openedForPrint: HTMLDetailsElement[] = []
function beforePrint() {
  openedForPrint = [
    ...document.querySelectorAll<HTMLDetailsElement>("details.evidence-fold:not([open])"),
  ]
  openedForPrint.forEach((d) => (d.open = true))
}
function afterPrint() {
  openedForPrint.forEach((d) => (d.open = false))
}

document.addEventListener("click", revealOnClick)
window.addEventListener("beforeprint", beforePrint)
window.addEventListener("afterprint", afterPrint)
document.addEventListener("nav", () => {
  reveal(window.location.hash)?.scrollIntoView()
})
