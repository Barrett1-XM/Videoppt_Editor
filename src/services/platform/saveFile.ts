type Downloads = { save(r: { filename: string; data: Blob }): Promise<unknown> };
type HostBridge = { use(name: string): Promise<unknown> };

/**
 * 把生成的文件交给用户保存。
 * 在线预览页面里，普通下载链接被沙箱禁用，要走宿主提供的 downloads 能力；
 * 本地运行时用普通的 <a download>。
 */
export async function saveFile(filename: string, data: Blob): Promise<void> {
  const host = (window as unknown as { claude?: HostBridge }).claude;
  if (host?.use) {
    const dl = (await host.use('downloads').catch(() => null)) as Downloads | null;
    if (dl) {
      try { await dl.save({ filename, data }); } catch (e) {
        if ((e as { code?: string }).code !== 'declined') throw new Error((e as Error).message || '保存失败');
      }
      return;
    }
  }
  // 链接要先放进页面再点：不在页面里的链接，有的浏览器会忽略 download 指定的文件名
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data);
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
