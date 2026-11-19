/** Logo upload: validate, shrink to <= 320px and keep it small, so it fits the API limit and prints quickly. */
export async function toLogoDataUrl(file: File, max = 320, maxChars = 300_000): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Please choose a PNG, JPG or WebP image.');
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bmp.width * k)); canvas.height = Math.max(1, Math.round(bmp.height * k));
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  let url = canvas.toDataURL('image/png');
  if (url.length > maxChars) url = canvas.toDataURL('image/jpeg', 0.85); // photos compress far better as JPEG
  if (url.length > maxChars) throw new Error('That image is too detailed. Please use a simpler logo.');
  return url;
}
