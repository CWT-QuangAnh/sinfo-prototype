import { apiClient } from '@/api/client';

/** Download the per-lot IPQC Excel report via the axios client (JWT + refresh-retry apply), then
 *  trigger a browser save using the server-provided filename from Content-Disposition. */
export async function downloadIpqcLotExcel(lotId: number): Promise<void> {
  const resp = await apiClient.get(`/ipqc/lots/${lotId}/export`, { responseType: 'blob' });
  const cd = (resp.headers['content-disposition'] as string | undefined) ?? '';
  const match = /filename\*=UTF-8''([^;]+)/.exec(cd) ?? /filename="([^"]+)"/.exec(cd);
  const filename = match ? decodeURIComponent(match[1]) : `ipqc-lot-${lotId}.xlsx`;
  const url = URL.createObjectURL(resp.data as Blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
