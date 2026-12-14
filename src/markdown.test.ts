import { describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { renderMarkdownToFragment } from "./markdown";

describe("markdown", () => {
  it("renders headings, inline formatting, safe links, code blocks, and interactive checkboxes", () => {
    const dom = new JSDOM("<!doctype html><html><body><div id='host'></div></body></html>");
    const doc = dom.window.document;
    const host = doc.getElementById("host")!;

    const toggled: number[] = [];
    const md = [
      "## Notes",
      "Hello **world** and *stars* with `code` and [Lumiverse](https://lumiverse.chat).",
      "Unsafe [click](javascript:alert(1)) stays plain text.",
      "- [ ] First task",
      "- [x] Second task",
      "```ts",
      "const x = 1 < 2;",
      "```",
    ].join("\n");

    const fragment = renderMarkdownToFragment(md, doc, {
      onToggleCheckbox: (line) => toggled.push(line),
    });
    host.appendChild(fragment);

    expect(host.querySelector("h2")?.textContent).toBe("Notes");
    expect(host.querySelector("strong")?.textContent).toBe("world");
    expect(host.querySelector("em")?.textContent).toBe("stars");

    const links = host.querySelectorAll("a");
    expect(links.length).toBe(1);
    expect(links[0]?.getAttribute("href")).toBe("https://lumiverse.chat");
    expect(host.textContent).toContain("[click](javascript:alert(1))");

    const checkboxes = host.querySelectorAll<HTMLInputElement>("input[type='checkbox']");
    expect(checkboxes.length).toBe(2);
    expect(checkboxes[0]?.checked).toBe(false);
    expect(checkboxes[1]?.checked).toBe(true);

    checkboxes[0]?.click();
    expect(toggled).toEqual([3]);

    expect(host.querySelector(".ln-md-codelang")?.textContent).toBe("ts");
    expect(host.querySelector("pre code")?.textContent).toBe("const x = 1 < 2;");
  });

  it("preserves intentional extra blank lines and separates bullet lists cleanly", () => {
    const dom = new JSDOM("<!doctype html><html><body><div id='host'></div></body></html>");
    const doc = dom.window.document;
    const host = doc.getElementById("host")!;

    const md = [
      "* First bullet",
      "",
      "",
      "* Second bullet",
    ].join("\n");

    host.appendChild(renderMarkdownToFragment(md, doc));

    expect(host.querySelectorAll("ul").length).toBe(2);
    expect(host.querySelectorAll(".ln-md-spacer").length).toBe(1);
  });
});
