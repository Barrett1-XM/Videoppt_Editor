/**
 * 服务器推送事件（SSE）的增量解析：网络一块块地到，块的边界可能切在一行中间，
 * 所以先攒着，凑满一行再处理。只关心 data: 行；一个事件可以有多行 data（按规范用换行连起来）。
 */
export class SseParser {
  private buffer = '';
  private data: string[] = [];

  /** 喂进一块文字，返回这块里凑齐的事件（每个事件是 data 的内容） */
  push(chunk: string): string[] {
    this.buffer += chunk;
    const events: string[] = [];
    let nl: number;
    while ((nl = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, nl).replace(/\r$/, '');
      this.buffer = this.buffer.slice(nl + 1);
      if (line === '') {
        if (this.data.length) events.push(this.data.join('\n'));
        this.data = [];
      } else if (line.startsWith('data:')) {
        this.data.push(line.slice(5).replace(/^ /, ''));
      }
      // 注释（: 开头）和 event:、id:、retry: 行都用不上，忽略
    }
    return events;
  }

  /** 流结束时，把最后一个没有空行收尾的事件也交出来 */
  flush(): string[] {
    const rest = this.push('\n\n');
    this.buffer = '';
    return rest;
  }
}
