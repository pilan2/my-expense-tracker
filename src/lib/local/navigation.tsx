"use client";
import { createContext, useContext, type AnchorHTMLAttributes } from "react";
import { notifyChange } from "./database";
export const LocationContext = createContext("/");
export function navigate(href: string, replace = false) {
  const url = new URL(href, location.origin);
  if (url.origin !== location.origin || !["http:", "https:"].includes(url.protocol)) throw new Error("앱 내부 주소만 이동할 수 있습니다.");
  window.history[replace ? "replaceState" : "pushState"](null, "", url.pathname + url.search + url.hash);
  window.dispatchEvent(new Event("expense-navigation"));
}
// 같은 화면 안에서 보기(달·필터 등)만 바꿀 때 쓴다. 화면을 다시 열면 스크롤이 맨 위로 가거나 그 주소에
// 예전에 저장된 위치로 튀므로, 주소만 바꿔 뒤로가기·새로고침 때 같은 보기로 열리게만 한다.
export function replaceUrlQuietly(href: string) {
  try { window.history.replaceState(window.history.state, "", href); } catch { /* 주소를 못 바꿔도 화면은 이미 바뀌었다. */ }
}
const router = { push: (href: string) => navigate(href), replace: (href: string) => navigate(href, true), refresh: notifyChange, back: () => history.back() };
export function useRouter() { return router; }
export function usePathname() { return useContext(LocationContext).split("?")[0]; }
export function useSearchParams() { return new URLSearchParams(useContext(LocationContext).split("?")[1] ?? ""); }
export class Redirect extends Error { constructor(public href: string) { super(href); } }
export class NotFound extends Error { constructor() { super("항목을 찾을 수 없습니다."); } }
export function redirect(href: string): never { throw new Redirect(href); }
export function notFound(): never { throw new NotFound(); }
export default function Link({ href, onClick, scroll, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; scroll?: boolean }) {
  void scroll;
  return <a {...props} href={href} onClick={event => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || props.target || props.download) return;
    const url = new URL(href, location.href);
    if (url.origin !== location.origin) return;
    event.preventDefault(); navigate(href);
  }} />;
}
