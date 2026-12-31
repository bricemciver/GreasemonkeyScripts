// Static markup and styles for the panel. It lives in a shadow root, so the site's
// oversized fonts and Bootstrap styles don't reach it.

export const PANEL_CSS = `
:host { all: initial; }
* { box-sizing: border-box; font-family: system-ui, "Segoe UI", sans-serif; }
[hidden] { display: none !important; }
button, input { font-size: 15px; }
button { cursor: pointer; border: 1px solid #bbb; background: #fff; color: #222; border-radius: 6px; padding: 7px 12px; }
button:disabled { opacity: .5; cursor: default; }
button.main { background: #8d4f45; border-color: #8d4f45; color: #fff; }
button:focus-visible, input:focus-visible, summary:focus-visible { outline: 3px solid #4a90d9; outline-offset: 1px; }
#launch { position: fixed; right: 20px; bottom: 20px; z-index: 99998; font-size: 17px; padding: 12px 18px; }
#panel { position: fixed; inset: 0; z-index: 99999; background: #f6f4f3; color: #222; display: flex; flex-direction: column; font-size: 15px; }
header { background: #fff; border-bottom: 1px solid #ddd; padding: 12px 20px; display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
h1 { font-size: 19px; margin: 0 12px 0 0; }
#close { margin-left: auto; }
input[type=date], #find { border: 1px solid #bbb; border-radius: 6px; background: #fff; color: #222; }
input[type=date] { padding: 6px; }
#status { padding: 8px 20px; background: #fff; border-bottom: 1px solid #ddd; min-height: 36px; }
#status.bad { color: #a11; }
main { flex: 1; display: flex; min-height: 0; }
aside { width: 310px; overflow: auto; padding: 14px 16px; border-right: 1px solid #ddd; background: #fff; }
aside label { display: flex; gap: 7px; padding: 3px 0 3px 20px; font-size: 13px; }
summary { padding: 6px 0; cursor: pointer; }
summary input { margin-right: 6px; }
#find { width: 100%; padding: 8px 10px; margin-bottom: 8px; }
#count { font-size: 13px; color: #555; margin-bottom: 8px; }
.links { display: flex; gap: 8px; margin-bottom: 8px; }
.links button { font-size: 13px; padding: 4px 10px; }
#list { flex: 1; overflow: auto; padding: 16px 20px; }
.row { display: grid; grid-template-columns: 95px 1fr; gap: 14px; padding: 12px 0; border-bottom: 1px solid #ddd; }
.time { font-weight: 700; font-size: 17px; }
.group { margin-bottom: 8px; }
.group > span { display: block; font-size: 12px; color: #666; margin-bottom: 4px; }
.group button { margin: 0 6px 6px 0; font-size: 14px; }
.group button:hover { border-color: #8d4f45; background: #fbf1ef; }
.note { color: #666; font-size: 13px; margin-top: 16px; }
@media (max-width: 760px) {
  main { flex-direction: column; overflow: auto; }
  aside { width: 100%; max-height: 35vh; border-right: 0; }
  #list { overflow: visible; }
}
`

export const PANEL_HTML = `
<button id="launch" class="main" type="button" hidden>See openings by day</button>
<div id="panel" role="dialog" aria-label="Openings by day" hidden>
  <header>
    <h1>Openings by day</h1>
    <button id="prev" type="button" aria-label="Previous day">&#9664;</button>
    <input id="date" type="date" aria-label="Date">
    <button id="next" type="button" aria-label="Next day">&#9654;</button>
    <button id="go" class="main" type="button">Find openings</button>
    <button id="stop" type="button" hidden>Stop</button>
    <button id="close" type="button">Close</button>
  </header>
  <div id="status" role="status"></div>
  <main>
    <aside>
      <input id="find" type="search" placeholder="Filter services, e.g. pedicure" aria-label="Filter services">
      <div id="count"></div>
      <div class="links">
        <button id="all" type="button">Tick all</button>
        <button id="none" type="button">Untick all</button>
      </div>
      <div id="services"></div>
    </aside>
    <div id="list"></div>
  </main>
</div>
`
