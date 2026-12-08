import { describe, it, expect } from "vitest";
import { signInternalBody, verifyInternalSignature } from "./internal-auth";

describe("internal-auth", () => {
  it("同じ鍵・本文なら検証が通る", () => {
    expect(verifyInternalSignature("b", signInternalBody("b", "k"), "k")).toBe(true);
  });
  it("本文・鍵・署名の違いや欠落は拒否", () => {
    const sig = signInternalBody("b", "k");
    expect(verifyInternalSignature("c", sig, "k")).toBe(false);
    expect(verifyInternalSignature("b", sig, "other")).toBe(false);
    expect(verifyInternalSignature("b", null, "k")).toBe(false);
    expect(verifyInternalSignature("b", "zz", "k")).toBe(false);
    expect(verifyInternalSignature("b", sig, null)).toBe(false);
  });
});
