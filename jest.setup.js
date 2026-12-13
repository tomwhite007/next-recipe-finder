// Learn more: https://github.com/testing-library/jest-dom
import "@testing-library/jest-dom";

// Polyfill the HTML Living Standard <search> element for jsdom (< 27), which
// otherwise instantiates HTMLUnknownElement instead of HTMLElement.
if (
  typeof document !== "undefined" &&
  typeof Document !== "undefined" &&
  typeof HTMLElement !== "undefined" &&
  typeof HTMLUnknownElement !== "undefined" &&
  document.createElement("search") instanceof HTMLUnknownElement
) {
  const originalCreateElement = Document.prototype.createElement;
  Document.prototype.createElement = function createElement(tagName, options) {
    const element = originalCreateElement.call(this, tagName, options);
    if (
      typeof tagName === "string" &&
      tagName.toLowerCase() === "search" &&
      element instanceof HTMLUnknownElement
    ) {
      Object.setPrototypeOf(element, HTMLElement.prototype);
    }
    return element;
  };
}
