import { PrintStyleTunerModal } from '../src/components/merchant/printer/PrintStyleTunerModal';
import { runScenario, report } from './harness';

const result = await runScenario(PrintStyleTunerModal, 'FIXED · 打印样式调校弹窗(已修复)');
report(result);
if (!result.pass) process.exitCode = 1;
