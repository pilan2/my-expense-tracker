import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "My Expense Tracker",
    short_name: "소비 트래커",
    description: "기기에 저장하는 개인 소비/판매 내역 관리",
    id: "/",
    scope: "/",
    start_url: "/",
    display: "standalone",
    background_color: "#fbb3cd",
    theme_color: "#fff5f7",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      // 안드로이드가 원 등 다른 모양으로 깎아도 그림이 잘리지 않게 여백을 둔 버전.
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
