import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MediaLibraryTrigger } from "./media-library-trigger";

describe("media library trigger", () => {
  it("uses the shared image icon and concise label", () => {
    const html = renderToStaticMarkup(createElement(MediaLibraryTrigger, { onClick: () => undefined }));

    expect(html).toContain("media-library-trigger");
    expect(html).toContain("<svg");
    expect(html).toContain("图片管理器");
    expect(html).not.toContain("从图片管理器选择");
  });
});
