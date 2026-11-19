/**
 * thermalStudioHarness.tsx — 开发专用独立入口
 * 仅服务 thermal-studio-harness.html：脱离宿主 App/登录/CloudBase，单独挂载小票设计器做视觉验证。
 * 不进入任何生产构建入口（vite 多页 dev 才可达）。
 */
import { createRoot } from 'react-dom/client';
import { ThermalStudioApp } from '../components/thermal-studio/ThermalStudioApp';
import '../index.css';

const shell = document.createElement('div');
shell.className = 'thermal-studio-shell';
shell.style.cssText = 'width:95vw;height:92vh;margin:2vh auto;overflow:hidden;background:#fff;';
document.body.appendChild(shell);

createRoot(shell).render(<ThermalStudioApp />);
