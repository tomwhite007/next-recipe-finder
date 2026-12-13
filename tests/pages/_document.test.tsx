/** @jest-environment node */

import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Document from "@/pages/_document";

interface MockHtmlProps {
  lang?: string;
  children?: ReactNode;
}

interface MockElementProps {
  children?: ReactNode;
}

jest.mock("next/document", () => ({
  Html: ({ lang, children }: MockHtmlProps) =>
    createElement("html", { lang }, children),
  Head: ({ children }: MockElementProps) =>
    createElement("head", null, children),
  Main: () => createElement("div", { id: "__next" }),
  NextScript: () => createElement("script", { "data-next-script": "true" }),
}));

describe("_document", () => {
  it("renders the HTML5 document shell with lang='en' and body classes", () => {
    const html = renderToStaticMarkup(<Document />);

    expect(html).toContain('<html lang="en">');
    expect(html).toContain("<head></head>");
    expect(html).toContain('<body class="min-h-screen antialiased">');
    expect(html).toContain('<div id="__next"></div>');
    expect(html).toContain('<script data-next-script="true"></script>');
  });
});
