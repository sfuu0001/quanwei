import { PrintStyleTunerModal } from './before/PrintStyleTunerModal.orig';
import { runScenario, report } from './harness';

const result = await runScenario(PrintStyleTunerModal, 'BEFORE · 打印样式调校弹窗(移植原始版本)');
report(result);
if (!result.pass) process.exitCode = 1;
