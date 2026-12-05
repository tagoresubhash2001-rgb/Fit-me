import { isNative } from './platform';

/**
 * Saves a generated file (CSV, PDF): the share sheet on Android/iOS (so the user can send it to their doctor) and
 * a normal download in the browser. Returns false when the user cancelled.
 */
export async function saveOrShare(blob: Blob, name: string): Promise<boolean> {
  try {
    if (isNative()) {
      const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
      const data = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(',')[1]);
        r.onerror = reject;
        r.readAsDataURL(blob);
      });
      const file = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache });
      await Share.share({ title: name, files: [file.uri] });
      return true;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  } catch (e) {
    if (String((e as Error)?.message ?? '').toLowerCase().includes('cancel')) return false;
    throw e;
  }
}
