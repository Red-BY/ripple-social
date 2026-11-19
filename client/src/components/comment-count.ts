/** How many Comments a Post has, as a label: "No Comments", "1 Comment", "1,234 Comments". */
export function formatCommentCount(count: number): string {
  if (count === 0) return "No Comments";
  return `${count.toLocaleString("en-US")} ${count === 1 ? "Comment" : "Comments"}`;
}
