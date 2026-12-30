/** Turns a backend code into words: "READY_FOR_DISPATCH" -> "Ready for dispatch". */
export function formatStatus(status: string): string {
  const words = status.replaceAll('_', ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
