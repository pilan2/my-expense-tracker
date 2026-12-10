import { redirect } from "@/lib/local/navigation";
import { itemFilterHref } from "@/lib/item-filter";

// 예전 장르 화면 주소(홈의 장르별 보기, 북마크)는 품목 목록의 장르·캐릭터 필터로 보낸다.
export default function BrowseGenreRedirect({ params, searchParams }: { params: { genre: string }; searchParams: { character?: string } }) {
  return redirect(itemFilterHref({ q: "", status: "all", genre: decodeURIComponent(params.genre), character: searchParams.character ?? null }));
}
