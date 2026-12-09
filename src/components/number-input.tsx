"use client";

// 숫자 입력창에 포커스된 채로 스크롤하면 브라우저가 마우스 휠로 값을 바꿔버려서,
// 포커스를 즉시 풀어(blur) 스크롤이 페이지 스크롤로만 동작하게 만든다.
// 아이폰은 type="number"만으로는 숫자 키패드가 아니라 일반 키보드를 띄우므로 inputMode를 함께 준다.
export function NumberInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const inputMode = props.inputMode ?? (Number(props.step) % 1 ? "decimal" : "numeric");
  return <input {...props} type="number" inputMode={inputMode} onWheel={(e) => e.currentTarget.blur()} />;
}
