import { redirect } from "@/lib/local/navigation";
import { itemFilterHref } from "@/lib/item-filter";

// 예전 캐릭터별 화면 주소는 품목 목록의 장르·캐릭터 필터로 보낸다.
export default function BrowseCharacterRedirect({ params }: { params: { genre: string; character: string } }) {
  return redirect(itemFilterHref({ q: "", status: "all", genre: decodeURIComponent(params.genre), character: decodeURIComponent(params.character) }));
}
