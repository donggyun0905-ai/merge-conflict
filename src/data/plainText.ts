/** A chat line without its `code` and **bold** marks, for places that show plain text (list previews, toasts). */
export const plainText = (text: string) => text.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/`/g, '')
