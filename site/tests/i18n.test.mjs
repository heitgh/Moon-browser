import assert from "node:assert/strict";
import test from "node:test";
import {
  getPageKey,
  getPagePath,
  getPageParams,
  locales,
  pageKeys,
} from "../lib/i18n.ts";

test("generates one localized route for every public page and locale", () => {
  assert.equal(getPageParams().length, pageKeys.length * locales.length);

  for (const locale of locales) {
    for (const page of pageKeys) {
      const path = getPagePath(locale, page);
      const segments = path.split("/").slice(2);
      assert.equal(path.startsWith(`/${locale}`), true);
      assert.equal(getPageKey(locale, segments), page);
    }
  }
});

test("keeps the equivalent page when switching locales", () => {
  for (const page of pageKeys) {
    const paths = locales.map((locale) => getPagePath(locale, page));
    for (const [index, locale] of locales.entries()) {
      const segments = paths[index].split("/").slice(2);
      assert.equal(getPageKey(locale, segments), page);
    }
  }
});
