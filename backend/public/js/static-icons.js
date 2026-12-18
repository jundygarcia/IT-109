// Replaces <span data-icon="name"> placeholders on static pages with SVG icons
document.querySelectorAll('[data-icon]').forEach((node) => {
  node.prepend(window.Eco.icon(node.dataset.icon));
});
