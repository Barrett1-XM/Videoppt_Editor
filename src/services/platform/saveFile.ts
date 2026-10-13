type Downloads = { save(r: { filename: string; data: Blob }): Promise<unknown> };
type ClaudeHost = { use(name: string): Promise<unknown> };

/**
 * 把生成的文件交给用户保存。
 * 在 claude.ai 的 Artifact 预览里，普通下载链接被沙箱禁用，要走宿主提供的 downloads 能力；
 * 本地运行时用普通的 <a download>。
 */
export async function saveFile(filename: string, data: Blob): Promise<void> {
  const host = (window as unknown as { claude?: ClaudeHost }).claude;
  if (host?.use) {
    const dl = (await host.use('downloads').catch(() => null)) as Downloads | null;
    if (dl) {
      try { await dl.save({ filename, data }); } catch (e) {
        if ((e as { code?: string }).code !== 'declined') throw new Error((e as Error).message || '保存失败');
      }
      return;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
