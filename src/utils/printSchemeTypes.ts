/** printScheme 的事件 detail 类型（独立小文件，避免 utils ↔ types 循环引用） */
export interface PrintSchemeChangedDetail {
  scheme: {
    mode: 'system' | 'custom';
    customDeviceId?: string;
    customWindowsPrinterName?: string;
  };
}
