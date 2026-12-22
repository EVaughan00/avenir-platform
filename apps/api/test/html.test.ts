import { describe, expect, it } from "vitest";
import { sanitizeHtml } from "../src/lib/html.js";

describe("sanitizeHtml", () => {
  it("strips scripts, event handlers, styles and unsafe URLs", () => {
    const attacks = [
      "<script>alert(1)</script>",
      "<style>body{display:none}</style>",
      "text <img src=x onerror=alert(1)> text",
      '<p style="position:fixed" class="x" id="y">x</p>',
      '<a href="javascript:alert(1)">x</a>',
      '<a href="JaVaScRiPt:alert(1)">x</a>',
      '<a href="java&#115;cript:alert(1)">x</a>',
      '<a href="java\nscript:alert(1)">x</a>',
      '<a href=" &#1; javascript:alert(1)">x</a>',
      '<a href="data:text/html,<script>alert(1)</script>">x</a>',
      '<a href="vbscript:alert(1)">x</a>',
      '<img src="javascript:alert(1)">',
      '<img src="data:image/svg+xml;base64,PHN2Zz4=">',
      "<svg/onload=alert(1)>",
      '<svg><a xlink:href="javascript:alert(1)">x</a></svg>',
      '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>',
      '<iframe src="https://evil.example"></iframe>',
      '<form action="https://evil.example"><input name="password"><button>x</button></form>',
      "<noscript><p title=\"</noscript><img src=x onerror=alert(1)>\">",
    ];
    for (const source of attacks) {
      expect(sanitizeHtml(source), source).not.toMatch(/<(script|style|svg|math|iframe|form|input)|\s(on\w+|style|class|id)=|(href|src)="?[^">]*(javascript|data|vbscript):/i);
    }
  });

  it("keeps text that looks like markup as text", () => {
    expect(sanitizeHtml('<p>&lt;a href="/x"&gt;</p>')).toBe('<p>&#x3C;a href="/x"></p>');
    expect(sanitizeHtml('<img src="/x.png" alt="&quot; onerror=&quot;alert(1)">')).toBe('<img src="/x.png" alt="&#x22; onerror=&#x22;alert(1)">');
  });
});
