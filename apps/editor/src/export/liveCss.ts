/**
 * CSS of the working page only (live.ts, cart.ts): page.css is shared with the canvas, where nothing is a link.
 * Every colour is a theme variable (theme/css.ts), so hover, press, focus and the bag follow the page's Look.
 */
export const LIVE_CSS = `
.lp-framed{scrollbar-width:none}.lp-framed::-webkit-scrollbar{display:none}
.lp-page a.lc,.lp-page button.lc,.lp-chrome button.lc{font:inherit;text-decoration:none;cursor:pointer;-webkit-appearance:none;appearance:none}
.lp-page button.lc:not(.lc-button),.lp-chrome button.lc:not(.lc-button){border:0;background:none;color:var(--lp-muted)}
.lp-page a.lc-link:hover,.lp-page a.lc-brand:hover,.lp-chrome button.lc-link:hover{color:var(--lp-title);text-decoration:underline}
.lp-page .lc-button,.lp-chrome .lc-button{transition:background-color 120ms,border-color 120ms,transform 60ms}
.lp-page .lc-button:hover,.lp-chrome .lc-button:hover{border-color:var(--lp-title);background:var(--lp-soft)}
.lp-page .lc-button-primary:hover,.lp-chrome .lc-button-primary:hover{border-color:var(--lp-accent);background:var(--lp-accent);color:var(--lp-on-accent)}
.lp-page .lc-button:active,.lp-chrome .lc-button:active{transform:translateY(1px)}
.lp-page .lc-button[aria-pressed=true]{box-shadow:0 0 0 2px var(--lp-bg),0 0 0 4px var(--lp-accent)}
.lp-page :focus-visible,.lp-chrome :focus-visible{outline:2px solid var(--lp-accent);outline-offset:2px}
.lp-page:focus{outline:none}
.lp-page input.lc-field,.lp-page select.lc-field,.lp-page textarea.lc-field{font:inherit;color:var(--lp-ink);padding:0 .5em;outline-offset:0;margin:0}
.lp-page textarea.lc-field{padding:.25em .5em;resize:none}
.lp-page select.lc-field{-webkit-appearance:auto;appearance:auto}
.lp-page input.lc-dot,.lp-page input.lc-tick{-webkit-appearance:none;appearance:none;margin:0;cursor:pointer}
.lp-page input.lc-dot:checked{border:.3em solid var(--lp-accent)}
.lp-page input.lc-tick:checked{border-color:var(--lp-accent);background:var(--lp-accent)}
.lp-page label.lc{cursor:pointer}
.lp-page button.lc.lc-choice{border:1px solid var(--lp-field);background:var(--lp-surface);color:var(--lp-ink)}
.lp-page button.lc.lc-choice.lc-on{border-color:var(--lp-accent);background:var(--lp-accent);color:var(--lp-on-accent)}
.lp-page .lp-invalid{border-color:var(--lp-accent);box-shadow:0 0 0 1px var(--lp-accent)}
.lp-page button.lc.lc-nav-toggle{border:1px solid var(--lp-field);background-color:var(--lp-surface);background-image:linear-gradient(currentColor,currentColor),linear-gradient(currentColor,currentColor),linear-gradient(currentColor,currentColor);background-size:50% 2px;background-repeat:no-repeat;background-position:center 30%,center 50%,center 70%;color:var(--lp-title)}
.lp-page button.lc.lc-nav-toggle:hover{border-color:var(--lp-title)}
.lp-nav-list{position:absolute;right:0;z-index:15;display:flex;flex-direction:column;gap:4px;min-width:12em;margin:0;padding:8px 0;list-style:none;border:1px solid var(--lp-line);border-radius:8px;background:var(--lp-surface)}
.lp-nav-list[hidden]{display:none}
.lp-nav-list .lc{position:static;display:block;padding:8px 16px;text-align:left}
.lp-form{display:none}
.lp-cover{position:absolute;inset:0;z-index:1;border-radius:8px;color:inherit}
.lp-cover:hover{box-shadow:0 0 0 2px var(--lp-accent)}
.lp-chrome{font-family:var(--lp-body);color:var(--lp-ink);font-size:16px;line-height:24px}
.lp-bag{position:fixed;right:16px;bottom:16px;z-index:20;padding:10px 18px;border-radius:999px;border:1px solid var(--lp-title);background:var(--lp-title);color:var(--lp-surface);font:inherit;cursor:pointer;outline:2px solid var(--lp-bg)}
.lp-bag[hidden]{display:none}
.lp-scrim,.lp-drawer{display:none}
.lp-open .lp-scrim{display:block;position:fixed;inset:0;z-index:30;background:var(--lp-ink);opacity:.35}
.lp-open .lp-drawer{display:flex;flex-direction:column;gap:16px;position:fixed;top:0;right:0;bottom:0;z-index:31;width:min(360px,100%);box-sizing:border-box;padding:24px;background:var(--lp-surface);border-left:1px solid var(--lp-line);overflow-y:auto}
.lp-drawer-title{margin:0;font:inherit;font-family:var(--lp-display);font-size:24px;line-height:32px;color:var(--lp-title)}
.lp-items{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px}
.lp-item{display:flex;flex-wrap:wrap;gap:2px 12px;padding-bottom:12px;border-bottom:1px solid var(--lp-line)}
.lp-item-name{flex:1 1 0;color:var(--lp-title)}.lp-item-detail{flex-basis:100%;color:var(--lp-muted)}
.lp-item .lc-link{position:static;flex-basis:100%;text-align:left;padding:0;text-decoration:underline}
.lp-total{margin:0;color:var(--lp-title)}
.lp-drawer-actions{display:flex;flex-direction:column;gap:8px}
.lp-drawer-actions .lc{position:static;padding:10px 16px}
.lp-drawer-actions .lc:disabled{opacity:.5;cursor:default}
`;
