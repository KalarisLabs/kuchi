// Only plain masthead navigation opts in. Gallery cards and other controls
// keep their existing click behavior.
let pressed: HTMLAnchorElement | null = null;

document.addEventListener('mousedown', (event) => {
  pressed = null;
  if (event.defaultPrevented || event.button !== 0 ||
      event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
      !(event.target instanceof Element)) return;

  const link = event.target.closest(
    '.site-header a[data-astro-prefetch="viewport"]:not([download], [target], [rel~="external"], [ping], [referrerpolicy])',
  );
  if (!(link instanceof HTMLAnchorElement) || link.isContentEditable) return;

  const url = new URL(link.href);
  const page = (path: string) => path.replace(/(?:\.html|\/)$/, '');
  if (url.origin !== location.origin || url.hash || page(url.pathname) === page(location.pathname)) return;
  pressed = link;
  link.click();
});

window.addEventListener('click', (event) => {
  if (!event.detail) return; // Keep the synthetic click and keyboard activation.
  if (event.target instanceof Node && pressed?.contains(event.target)) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  pressed = null;
}, { capture: true });
