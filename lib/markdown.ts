const MAX_CHUNK_CHARS = 6000;

export function splitMarkdown(markdown: string, maxChars = MAX_CHUNK_CHARS): string[] {
  if (markdown.trim().length === 0) return [];
  const normalized = markdown.replace(/\r\n/g, "\n");
  const blocks = normalized.split(/(?=^#{1,6}\s)/m);
  const chunks: string[] = [];
  let current = "";

  const pushBlock = (block: string) => {
    if (block.length > maxChars) {
      const paragraphs = block.split(/\n{2,}/);
      for (const paragraph of paragraphs) {
        if (paragraph.length > maxChars) {
          for (let i = 0; i < paragraph.length; i += maxChars) {
            const piece = paragraph.slice(i, i + maxChars);
            if (current.length + piece.length > maxChars && current) {
              chunks.push(current);
              current = "";
            }
            current += piece;
          }
        } else if (current.length + paragraph.length + 2 > maxChars && current) {
          chunks.push(current);
          current = paragraph;
        } else {
          current += (current ? "\n\n" : "") + paragraph;
        }
      }
    } else if (current.length + block.length > maxChars && current) {
      chunks.push(current);
      current = block;
    } else {
      current += block;
    }
  };

  for (const block of blocks) pushBlock(block);
  if (current.trim()) chunks.push(current);
  return chunks;
}
