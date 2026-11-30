// 2026-11-18 UI: 视觉对齐「菜品沽清」母版（仅样式，无逻辑改动）
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Package,
  Plus,
  Search,
  LayoutGrid,
  List,
  AlertTriangle,
  Truck,
  DollarSign,
  ShoppingCart,
  CheckCircle2,
  Clock,
  Building2,
  ArrowRight,
  Filter,
  X,
  FileText,
  Save,
  Check,
  Edit2,
  Sliders,
  Sparkles,
  Phone,
  MapPin,
  Calendar,
  ShieldCheck,
  Thermometer,
  RotateCcw,
  Boxes,
  TrendingDown,
  TrendingUp,
  Trash2,
  Layers,
  PackageCheck,
  ArrowDownToLine,
  Download,
  Flame,
  Scale,
  ShoppingBag,
  Edit3,
  UserCheck
} from 'lucide-react';
import { MaterialItem, PurchaseRecord, DishItem } from '../../types';
/* 【阶段 E1】采购记录按车隔离（数据项打 truckId，不改 storage 键） */
import { getActiveTruckId } from '../../utils/businessStatusEngine';
import { readTruckScopedList, writeTruckScopedList, TruckScoped } from '../../utils/scopedList';
import { INITIAL_MATERIALS, INITIAL_PURCHASE_RECORDS } from '../../data/mockEnhancedData';

import { safeGetStorage, safeSetStorage } from '../../utils/safeStorage';
import { globalVersionEngine } from '../../utils/versionPointerEngine';
import {
  STANDARD_MATERIAL_TEMPLATES,
  MaterialTemplate,
  instantiateMaterialFromTemplate,
  exportMaterialTemplatesJson
} from '../../data/materialTemplates';
import { MaterialTemplateModal } from './material/MaterialTemplateModal';
import { MaterialStockInModal } from './material/MaterialStockInModal';
import { WeightSkewerCalculatorModal } from './material/WeightSkewerCalculatorModal';
import { SkewerProcessingModal } from './material/SkewerProcessingModal';
import { PurchaseDetailTraceModal } from './material/PurchaseDetailTraceModal';
import { AccountAuditDrawer } from './AccountAuditDrawer';
import { softDeleteToRecycleBin } from '../../utils/recycleBinEngine';

interface MaterialViewProps {
  showToast: (msg: string) => void;
}

const STORAGE_KEY = 'obsidian_truck_materials';
const PURCHASE_STORAGE_KEY = 'obsidian_truck_purchase_records';

export const MaterialView: React.FC<MaterialViewProps> = ({ showToast }) => {
  /* 【阶段 E2】物料按当前车隔离：数据项打 truckId（不改 storage 键） */
  const [materials, setMaterials] = useState<(MaterialItem & TruckScoped)[]>(() => {
    return readTruckScopedList<MaterialItem & TruckScoped>(
      STORAGE_KEY, INITIAL_MATERIALS as (MaterialItem & TruckScoped)[], getActiveTruckId()
    );
  });

  // Listen to external data restoration from Version Tracking Engine
  useEffect(() => {
    const handleDataRestored = (e: Event) => {
      const customEvt = e as CustomEvent<{ module: string }>;
      if (!customEvt.detail || customEvt.detail.module === 'materials') {
        /* 【阶段 E2】重读也按当前车过滤 */
        setMaterials(readTruckScopedList<MaterialItem & TruckScoped>(
          STORAGE_KEY, INITIAL_MATERIALS as (MaterialItem & TruckScoped)[], getActiveTruckId()
        ));
      }
    };
    window.addEventListener('obsidian_data_restored', handleDataRestored);
    return () => window.removeEventListener('obsidian_data_restored', handleDataRestored);
  }, []);

  /* 【阶段 E1】采购记录按当前车隔离；旧数据（无 truckId）归一为 truck-01 */
  const [purchaseRecords, setPurchaseRecords] = useState<(PurchaseRecord & TruckScoped)[]>(() => {
    return readTruckScopedList<PurchaseRecord & TruckScoped>(
      PURCHASE_STORAGE_KEY, INITIAL_PURCHASE_RECORDS as (PurchaseRecord & TruckScoped)[], getActiveTruckId()
    );
  });

  // Save to storage
  const saveMaterials = (newMaterials: MaterialItem[]) => {
    const scoped = newMaterials as (MaterialItem & TruckScoped)[];
    setMaterials(scoped);
    /* 【阶段 E2】只替换当前车物料，保留其他车 */
    writeTruckScopedList(
      STORAGE_KEY, scoped, getActiveTruckId(),
      INITIAL_MATERIALS as (MaterialItem & TruckScoped)[]
    );
  };

  const savePurchaseRecords = (newRecords: PurchaseRecord[]) => {
    const scoped = newRecords as (PurchaseRecord & TruckScoped)[];
    setPurchaseRecords(scoped);
    /* 【阶段 E1】只替换当前车条目，保留其他车采购记录 */
    writeTruckScopedList(
      PURCHASE_STORAGE_KEY, scoped, getActiveTruckId(),
      INITIAL_PURCHASE_RECORDS as (PurchaseRecord & TruckScoped)[]
    );
  };

  // Filters & Views
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [selectedCategory, setSelectedCategory] = useState<string>('全部');
  const [selectedStatus, setSelectedStatus] = useState<string>('全部');
  const [selectedSupplierFilter, setSelectedSupplierFilter] = useState<string>('全部');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modals state
  const [editingMaterial, setEditingMaterial] = useState<MaterialItem | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editHighlightField, setEditHighlightField] = useState<string | null>(null);

  // 编辑弹窗内各个字段容器与输入框 Refs
  const editFieldRefs = {
    brand: useRef<HTMLDivElement>(null),
    specPackaging: useRef<HTMLDivElement>(null),
    pricePerKg: useRef<HTMLDivElement>(null),
    platformName: useRef<HTMLDivElement>(null),
    name: useRef<HTMLDivElement>(null),
    currentStock: useRef<HTMLDivElement>(null),
    purchasePrice: useRef<HTMLDivElement>(null),
    supplier: useRef<HTMLDivElement>(null),
    supplierContact: useRef<HTMLDivElement>(null),
    storageLocation: useRef<HTMLDivElement>(null),
    storageTempZone: useRef<HTMLDivElement>(null),
    shelfLife: useRef<HTMLDivElement>(null)
  };

  // 自动滚动与聚焦定位处理
  useEffect(() => {
    if (isEditModalOpen && editHighlightField) {
      const timer = setTimeout(() => {
        const targetRef = editFieldRefs[editHighlightField as keyof typeof editFieldRefs];
        if (targetRef && targetRef.current) {
          targetRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
          const input = targetRef.current.querySelector('input, select');
          if (input) {
            (input as HTMLElement).focus();
            if ('select' in input && typeof (input as HTMLInputElement).select === 'function') {
              (input as HTMLInputElement).select();
            }
          }
        }
      }, 180);
      return () => clearTimeout(timer);
    }
  }, [isEditModalOpen, editHighlightField]);

  // Material Template Modal & Stock-In Modal
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [isStockInModalOpen, setIsStockInModalOpen] = useState(false);
  const [stockInTargetMaterial, setStockInTargetMaterial] = useState<MaterialItem | null>(null);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState<Partial<MaterialItem>>({
    sku: '',
    name: '',
    category: '肉类原料',
    currentStock: 0, // 遵从要求：默认在库设为0，待商家手动上架
    safetyStock: 10,
    reorderSuggestion: 20,
    unit: 'kg',
    purchasePrice: 45.0,
    storageLocation: '冷库 A-01',
    storageTempZone: '冷藏 0-4℃',
    supplier: '中粮安达直供冷链',
    supplierContact: '张经理',
    supplierPhone: '13812345678',
    supplierLeadDays: 1,
    supplierRating: 5,
    shelfLifeDays: 7,
    batchNo: `LOT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-01`,
    standardYieldRate: 0.85,
    spec: '标准真空袋装'
  });

  const [adjustModalItem, setAdjustModalItem] = useState<MaterialItem | null>(null);
  const [adjustTargetStock, setAdjustTargetStock] = useState<number>(0);
  const [adjustReason, setAdjustReason] = useState<string>('日常实盘校准');

  const [restockModalItem, setRestockModalItem] = useState<MaterialItem | null>(null);
  const [restockQty, setRestockQty] = useState<number>(20);
  const [restockPrice, setRestockPrice] = useState<number>(0);
  const [restockSupplier, setRestockSupplier] = useState<string>('');
  const [restockNote, setRestockNote] = useState<string>('');

  const [isNewOrderModalOpen, setIsNewOrderModalOpen] = useState<boolean>(false);
  const [newOrderForm, setNewOrderForm] = useState({
    sku: 'SKU-RM-001',
    itemName: '澳洲和牛肋条肉 (冷藏真空)',
    category: '肉类原料',
    supplier: '中粮安达直供冷链',
    quantity: 15,
    unit: 'kg',
    unitPrice: 128.0,
    buyer: '张采购 (EMP-8003)',
    notes: '急采晚市高峰预备货源',
    // 采购商品与规格扩展字段
    platformName: '美菜网 (企业餐饮供应链平台)',
    procurementMethod: '平台采购',
    brand: '恒阳食品 / 双汇',
    specGramsPerPack: 500,
    specPacksPerBox: 20,
    specBoxes: 2,
    pricePerKg: 128.0,
    destinationLocation: '餐车·车载冷冻立柜 A-01',
    standardCode: 'GB/T 20575-2020 / GB 2707',
    flavor: '原味',
    productForm: '原切冷冻生肉块',
    storageMethod: '冷冻 -18℃以下'
  });

  // 重量除算与成本测算器弹窗状态
  const [isCalculatorOpen, setIsCalculatorOpen] = useState<boolean>(false);
  const [calcModalDefaultKg, setCalcModalDefaultKg] = useState<number>(5);
  const [calcModalDefaultPrice, setCalcModalDefaultPrice] = useState<number>(48);
  const [calcModalDefaultName, setCalcModalDefaultName] = useState<string>('指定原料');

  // 原料穿串加工转化与成品在售管理弹窗状态
  const [isProcessingModalOpen, setIsProcessingModalOpen] = useState<boolean>(false);
  const [processingTargetMaterial, setProcessingTargetMaterial] = useState<MaterialItem | null>(null);
  const [processingHighlightField, setProcessingHighlightField] = useState<string | null>(null);

  // 采购商品全量履约与溯源资质档案弹窗状态
  const [selectedTraceRecord, setSelectedTraceRecord] = useState<PurchaseRecord | null>(null);
  const [isTraceModalOpen, setIsTraceModalOpen] = useState<boolean>(false);

  // Calculate KPI metrics
  const lowStockCount = materials.filter((m) => m.currentStock <= m.safetyStock).length;
  const totalSpend = purchaseRecords.reduce((sum, r) => sum + r.totalAmount, 0);
  const inTransitCount = purchaseRecords.filter((r) => r.status === 'in_transit').length;
  const pendingCount = purchaseRecords.filter((r) => r.status === 'pending_approval').length;
  const allSuppliers = useMemo(() => {
    return Array.from(new Set(materials.map((m) => m.supplier).filter(Boolean)));
  }, [materials]);

  const categories = ['全部', '肉类原料', '海鲜水产', '蔬菜品类', '豆制品类', '饮品辅料', '消耗包材', '主食面点'];

  // Filtered materials
  const filteredMaterials = materials.filter((m) => {
    const matchCat = selectedCategory === '全部' || m.category === selectedCategory;
    const matchStatus =
      selectedStatus === '全部' ||
      (selectedStatus === '预警补充' && m.currentStock <= m.safetyStock) ||
      (selectedStatus === '采购在途' && m.status === 'in_transit') ||
      (selectedStatus === '库存充裕' && m.currentStock > m.safetyStock);
    const matchSupplier = selectedSupplierFilter === '全部' || m.supplier === selectedSupplierFilter;
    const matchSearch =
      m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (m.supplier && m.supplier.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (m.storageLocation && m.storageLocation.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchCat && matchStatus && matchSupplier && matchSearch;
  });

  // Edit Material Action
  const handleOpenEdit = (item: MaterialItem, fieldToHighlight?: string) => {
    setEditingMaterial({ ...item });
    setEditHighlightField(fieldToHighlight || null);
    setIsEditModalOpen(true);
  };

  const handleJumpToEditField = (fieldKey: string) => {
    setEditHighlightField(fieldKey);
    const targetRef = editFieldRefs[fieldKey as keyof typeof editFieldRefs];
    if (targetRef && targetRef.current) {
      targetRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const input = targetRef.current.querySelector('input, select');
      if (input) {
        (input as HTMLElement).focus();
        if ('select' in input && typeof (input as HTMLInputElement).select === 'function') {
          (input as HTMLInputElement).select();
        }
      }
    }
  };

  const handleSaveEditMaterial = () => {
    if (!editingMaterial) return;
    const oldMaterial = materials.find((m) => m.id === editingMaterial.id);
    const updatedItem = { ...editingMaterial, updatedAt: new Date().toISOString() };
    const updatedList = materials.map((m) => (m.id === editingMaterial.id ? updatedItem : m));
    
    if (oldMaterial) {
      globalVersionEngine.recordDataMutation({
        module: 'materials',
        entityId: editingMaterial.id,
        entityName: editingMaterial.name,
        actionType: 'update',
        beforeData: oldMaterial,
        afterData: updatedItem
      });
    }

    saveMaterials(updatedList);
    setIsEditModalOpen(false);
    setEditingMaterial(null);
    showToast(`原料档案 [${editingMaterial.name}] 信息修改已保存生效！`);
  };

  // Quick Stock Adjustment Action
  const handleOpenAdjust = (item: MaterialItem) => {
    setAdjustModalItem(item);
    setAdjustTargetStock(item.currentStock);
    setAdjustReason('日常实盘校对修正');
  };

  const handleConfirmAdjust = () => {
    if (!adjustModalItem) return;
    const variance = adjustTargetStock - adjustModalItem.currentStock;
    const updatedItem = {
      ...adjustModalItem,
      currentStock: adjustTargetStock,
      status: (adjustTargetStock <= adjustModalItem.safetyStock ? 'warning' : 'normal') as 'warning' | 'normal',
      updatedAt: new Date().toISOString(),
      remark: `${new Date().toLocaleDateString()}: ${adjustReason} (${variance >= 0 ? '+' : ''}${variance.toFixed(1)}${adjustModalItem.unit})`
    };
    const updatedList = materials.map((m) =>
      m.id === adjustModalItem.id ? updatedItem : m
    );

    globalVersionEngine.recordDataMutation({
      module: 'materials',
      entityId: adjustModalItem.id,
      entityName: adjustModalItem.name,
      actionType: 'update',
      beforeData: adjustModalItem,
      afterData: updatedItem,
      customSummary: `库存实盘校准：${adjustModalItem.currentStock} -> ${adjustTargetStock} ${adjustModalItem.unit} (${adjustReason})`
    });

    saveMaterials(updatedList);
    setAdjustModalItem(null);
    showToast(`库存校准完成！[${adjustModalItem.name}] 库存量更新为 ${adjustTargetStock} ${adjustModalItem.unit}`);
  };

  // Quick Inline Stock Inc/Dec
  const handleInlineStockChange = (id: string, delta: number) => {
    const target = materials.find((m) => m.id === id);
    if (!target) return;
    const nextStock = Math.max(0, parseFloat((target.currentStock + delta).toFixed(1)));
    const updatedItem = {
      ...target,
      currentStock: nextStock,
      status: (nextStock <= target.safetyStock ? 'warning' : 'normal') as 'warning' | 'normal',
      updatedAt: new Date().toISOString()
    };
    const updatedList = materials.map((m) =>
      m.id === id ? updatedItem : m
    );

    globalVersionEngine.recordDataMutation({
      module: 'materials',
      entityId: target.id,
      entityName: target.name,
      actionType: 'update',
      beforeData: target,
      afterData: updatedItem,
      customSummary: `快捷修改库存：${target.currentStock} -> ${nextStock} ${target.unit}`
    });

    saveMaterials(updatedList);
    showToast(`[${target.name}] 库存已调整为 ${nextStock} ${target.unit}`);
  };

  // Manual Stock-In (On-Shelf) Action
  const handleOpenStockIn = (item: MaterialItem) => {
    setStockInTargetMaterial(item);
    setIsStockInModalOpen(true);
  };

  const handleConfirmStockIn = (params: {
    materialId: string;
    arrivalQty: number;
    batchNo: string;
    unitPrice: number;
    supplier: string;
    storageLocation: string;
    expiryDate: string;
    notes: string;
  }) => {
    const target = materials.find((m) => m.id === params.materialId);
    if (!target) return;

    const newStock = parseFloat((target.currentStock + params.arrivalQty).toFixed(1));
    const updatedItem: MaterialItem = {
      ...target,
      currentStock: newStock,
      status: (newStock <= target.safetyStock ? 'warning' : 'normal') as 'warning' | 'normal',
      stockStatus: 'in_stock',
      isInStock: true,
      batchNo: params.batchNo || target.batchNo,
      storageLocation: params.storageLocation || target.storageLocation,
      supplier: params.supplier || target.supplier,
      purchasePrice: params.unitPrice || target.purchasePrice,
      lastPurchased: new Date().toISOString().slice(0, 10),
      purchaseCount: (target.purchaseCount || 0) + 1,
      updatedAt: new Date().toISOString(),
      remark: `${new Date().toLocaleDateString()}: 手动验收入库 +${params.arrivalQty}${target.unit} (${params.notes})`
    };

    const updatedList = materials.map((m) => (m.id === params.materialId ? updatedItem : m));
    saveMaterials(updatedList);

    // Auto-record purchase receipt
    const newRecord: PurchaseRecord = {
      id: `po-${Date.now()}`,
      purchaseNo: `RCV-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`,
      timestamp: new Date().toLocaleString('zh-CN', { hour12: false }).slice(0, 16),
      itemName: target.name,
      category: target.category,
      supplier: params.supplier || target.supplier,
      quantity: params.arrivalQty,
      unit: target.unit,
      unitPrice: params.unitPrice || target.purchasePrice,
      totalAmount: params.arrivalQty * (params.unitPrice || target.purchasePrice),
      status: 'completed',
      buyer: '商家现地验收 (手动上架)',
      notes: `手动验收入库上架 - 批次:${params.batchNo} (${params.notes})`
    };
    savePurchaseRecords([newRecord, ...purchaseRecords]);

    globalVersionEngine.recordDataMutation({
      module: 'materials',
      entityId: target.id,
      entityName: target.name,
      actionType: 'update',
      beforeData: target,
      afterData: updatedItem,
      customSummary: `手动入库上架：${target.currentStock} -> ${newStock} ${target.unit} (批次: ${params.batchNo})`
    });

    showToast(`原料【${target.name}】已成功验收入库上架 ${params.arrivalQty} ${target.unit}！在库状态已转为在售。`);
  };

  // Template Actions
  const handleApplyTemplate = (template: MaterialTemplate) => {
    const existingIndex = materials.findIndex((m) => m.name.trim() === template.name.trim());
    if (existingIndex >= 0) {
      const existing = materials[existingIndex];
      const updated: MaterialItem = {
        ...existing,
        currentStock: 0, // 严格遵从要求：在库设为0
        safetyStock: template.safetyStock,
        reorderSuggestion: template.reorderSuggestion,
        unit: template.unit,
        purchasePrice: template.purchasePrice,
        storageLocation: template.storageLocation,
        storageTempZone: template.storageTempZone,
        supplier: template.supplier,
        supplierContact: template.supplierContact,
        supplierPhone: template.supplierPhone,
        supplierLeadDays: template.supplierLeadDays,
        supplierRating: template.supplierRating,
        shelfLifeDays: template.shelfLifeDays,
        standardYieldRate: template.standardYieldRate,
        spec: template.spec,
        status: 'warning',
        stockStatus: 'out_of_stock',
        isInStock: false,
        updatedAt: new Date().toISOString()
      };
      const updatedList = [...materials];
      updatedList[existingIndex] = updated;
      saveMaterials(updatedList);
      globalVersionEngine.recordDataMutation({
        module: 'materials',
        entityId: existing.id,
        entityName: existing.name,
        actionType: 'update',
        beforeData: existing,
        afterData: updated,
        customSummary: `从模板刷新原料档案【${template.name}】(在库已置0待上架)`
      });
      showToast(`已从标准模板刷新【${template.name}】，实际在库已设为 0 (待手动上架)！`);
    } else {
      const newMat = instantiateMaterialFromTemplate(template);
      saveMaterials([newMat, ...materials]);
      globalVersionEngine.recordDataMutation({
        module: 'materials',
        entityId: newMat.id,
        entityName: newMat.name,
        actionType: 'create',
        beforeData: null,
        afterData: newMat,
        customSummary: `从模板库载入原料档案【${template.name}】(在库已置0待上架)`
      });
      showToast(`已从标准模板载入原料【${template.name}】，实际在库为 0 (待手动上架)！`);
    }
  };

  const handleBatchApplyTemplates = (templates: MaterialTemplate[]) => {
    const currentList = [...materials];
    let addedCount = 0;
    let updatedCount = 0;

    templates.forEach((tpl) => {
      const idx = currentList.findIndex((m) => m.name.trim() === tpl.name.trim());
      if (idx >= 0) {
        currentList[idx] = {
          ...currentList[idx],
          currentStock: 0, // 遵从要求：在库统一设为0
          safetyStock: tpl.safetyStock,
          reorderSuggestion: tpl.reorderSuggestion,
          unit: tpl.unit,
          purchasePrice: tpl.purchasePrice,
          storageLocation: tpl.storageLocation,
          storageTempZone: tpl.storageTempZone,
          supplier: tpl.supplier,
          shelfLifeDays: tpl.shelfLifeDays,
          standardYieldRate: tpl.standardYieldRate,
          spec: tpl.spec,
          status: 'warning',
          stockStatus: 'out_of_stock',
          isInStock: false,
          updatedAt: new Date().toISOString()
        };
        updatedCount++;
      } else {
        currentList.unshift(instantiateMaterialFromTemplate(tpl));
        addedCount++;
      }
    });

    saveMaterials(currentList);
    showToast(`已批量调用 ${templates.length} 项标准原料模板！(新增 ${addedCount} 种，更新 ${updatedCount} 种，实际在库统一置为 0)`);
  };

  // Apply Single Template and Immediately Open Stock-In Modal
  const handleApplyAndStockIn = (template: MaterialTemplate) => {
    let targetItem: MaterialItem;
    const existingIndex = materials.findIndex((m) => m.name.trim() === template.name.trim());
    if (existingIndex >= 0) {
      const existing = materials[existingIndex];
      targetItem = {
        ...existing,
        currentStock: 0, // 遵从要求：在库初始设为0
        safetyStock: template.safetyStock,
        reorderSuggestion: template.reorderSuggestion,
        unit: template.unit,
        purchasePrice: template.purchasePrice,
        storageLocation: template.storageLocation,
        storageTempZone: template.storageTempZone,
        supplier: template.supplier,
        supplierContact: template.supplierContact,
        supplierPhone: template.supplierPhone,
        supplierLeadDays: template.supplierLeadDays,
        supplierRating: template.supplierRating,
        shelfLifeDays: template.shelfLifeDays,
        standardYieldRate: template.standardYieldRate,
        spec: template.spec,
        status: 'warning',
        stockStatus: 'out_of_stock',
        isInStock: false,
        updatedAt: new Date().toISOString()
      };
      const updatedList = [...materials];
      updatedList[existingIndex] = targetItem;
      saveMaterials(updatedList);
    } else {
      targetItem = instantiateMaterialFromTemplate(template);
      saveMaterials([targetItem, ...materials]);
    }

    setStockInTargetMaterial(targetItem);
    setIsStockInModalOpen(true);
    showToast(`已调用【${template.name}】标准模板！当前在库已设为 0，请录入实际到货数量与批次完成上架。`);
  };

  // Quick Download Standard Template Library JSON
  const handleDownloadTemplateJson = () => {
    try {
      const jsonText = exportMaterialTemplatesJson(STANDARD_MATERIAL_TEMPLATES);
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `material_safety_stock_templates_${new Date().toISOString().slice(0, 10)}.json`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast(`已成功导出包含 ${STANDARD_MATERIAL_TEMPLATES.length} 项原料安全库存标准模板文件 (JSON)！`);
    } catch (err: any) {
      showToast(`导出失败: ${err.message || '未知错误'}`);
    }
  };

  // Reset All Stock to Zero
  const handleResetAllStockToZero = () => {
    if (!confirm('确认将所有原料的实际在库库存统一归零 (设为0) 吗？\n操作后需要商家根据实际到货手动验收入库上架。')) {
      return;
    }
    const updated = materials.map((m) => ({
      ...m,
      currentStock: 0,
      status: 'warning' as const,
      stockStatus: 'out_of_stock' as const,
      isInStock: false,
      updatedAt: new Date().toISOString()
    }));
    saveMaterials(updated);
    globalVersionEngine.recordDataMutation({
      module: 'materials',
      entityId: 'all',
      entityName: '全量原物料',
      actionType: 'update',
      beforeData: materials,
      afterData: updated,
      customSummary: '执行原料在库库存一键归零 (待商家手动入库上架)'
    });
    showToast('全量原料在库库存已重置归零！请点击【手动入库上架】录入实物。');
  };

  // --- 穿串加工转化与在售状态管理 ---
  const handleOpenProcessingForMaterial = (item?: MaterialItem, fieldToHighlight?: string) => {
    setProcessingTargetMaterial(item || materials[0] || null);
    setProcessingHighlightField(fieldToHighlight || null);
    setIsProcessingModalOpen(true);
  };

  const handleConfirmProcessing = (params: {
    materialId: string;
    isFinishedSkewer: boolean;
    yieldSkewerCount: number;
    skewerLocation: string;
    isOnSale: boolean;
    linkedDishName: string;
    linkedDishId?: string;
    isUsed: boolean;
    usedQuantity: number;
    operator: string;
    notes: string;
    matchingSuppliesSummary?: string;
    brand?: string;
    spec?: string;
    specGramsPerPack?: number;
    specPacksPerBox?: number;
    pricePerKg?: number;
  }) => {
    const target = materials.find((m) => m.id === params.materialId);
    if (!target) return;

    // 扣除投料使用的原料数量
    const safeUsed = params.isUsed ? Math.min(target.currentStock, params.usedQuantity) : 0;
    const newStock = parseFloat(Math.max(0, target.currentStock - safeUsed).toFixed(2));

    const updatedItem: MaterialItem = {
      ...target,
      brand: params.brand !== undefined ? params.brand : target.brand,
      spec: params.spec !== undefined ? params.spec : target.spec,
      specGramsPerPack: params.specGramsPerPack !== undefined ? params.specGramsPerPack : target.specGramsPerPack,
      specPacksPerBox: params.specPacksPerBox !== undefined ? params.specPacksPerBox : target.specPacksPerBox,
      pricePerKg: params.pricePerKg !== undefined ? params.pricePerKg : target.pricePerKg,
      currentStock: newStock,
      remainingStock: newStock,
      isFinishedSkewer: params.isFinishedSkewer,
      yieldSkewerCount: params.yieldSkewerCount,
      skewerLocation: params.skewerLocation,
      isOnSale: params.isOnSale,
      linkedDishName: params.linkedDishName,
      linkedDishId: params.linkedDishId,
      isUsed: params.isUsed,
      usedQuantity: (target.usedQuantity || 0) + safeUsed,
      status: (newStock <= target.safetyStock ? 'warning' : 'normal') as 'warning' | 'normal',
      updatedAt: new Date().toISOString(),
      remark: `${new Date().toLocaleDateString()}: 穿串加工制成 ${params.yieldSkewerCount} 串，放置于【${params.skewerLocation}】，${params.isOnSale ? '已联动上架在售' : '未上架'}，消耗用料 ${safeUsed}${target.unit} (${params.notes})${params.matchingSuppliesSummary ? ` [${params.matchingSuppliesSummary}]` : ''}`
    };

    const updatedList = materials.map((m) => (m.id === params.materialId ? updatedItem : m));
    saveMaterials(updatedList);

    // 同步更新关联菜品的在售状态与前台打通
    if (params.linkedDishId || params.linkedDishName) {
      // 【2026-11-20 菜品污染修复】兜底改空数组，缓存为空时不把演示菜单写回存储
      const storedDishes = safeGetStorage<DishItem[]>('obsidian_truck_dishes', []);
      let dishUpdated = false;
      const updatedDishes = (Array.isArray(storedDishes) ? storedDishes : []).map((dish) => {
        if ((params.linkedDishId && dish.id === params.linkedDishId) || (!params.linkedDishId && dish.name === params.linkedDishName)) {
          dishUpdated = true;
          return {
            ...dish,
            available: params.isOnSale,
            craftStandardNote: dish.craftStandardNote || `由原料【${target.name}】穿串加工产出，存放在【${params.skewerLocation}】`
          };
        }
        return dish;
      });
      if (dishUpdated) {
        safeSetStorage('obsidian_truck_dishes', updatedDishes);
        window.dispatchEvent(new CustomEvent('obsidian_dishes_updated', { detail: updatedDishes }));
      }
    }

    window.dispatchEvent(new CustomEvent('obsidian_materials_updated', { detail: updatedList }));
    window.dispatchEvent(new CustomEvent('obsidian_data_restored'));

    globalVersionEngine.recordDataMutation({
      module: 'materials',
      entityId: target.id,
      entityName: target.name,
      actionType: 'update',
      beforeData: target,
      afterData: updatedItem,
      customSummary: `原料出串加工：制成 ${params.yieldSkewerCount}串，库位: ${params.skewerLocation}，消耗原料 ${safeUsed}${target.unit}${params.matchingSuppliesSummary ? `，${params.matchingSuppliesSummary}` : ''}`
    });

    showToast(
      `原料【${target.name}】穿串加工台账已入账！成功制成 ${params.yieldSkewerCount} 串，放置在 ${params.skewerLocation}，${params.isOnSale ? '已联动上架在售' : '已入库备料'}。`
    );
  };

  // 快速切换在售/下架状态并同步菜品
  const handleToggleOnSale = (item: MaterialItem) => {
    const nextState = !item.isOnSale;
    const updated: MaterialItem = {
      ...item,
      isOnSale: nextState,
      updatedAt: new Date().toISOString()
    };
    const updatedList = materials.map((m) => (m.id === item.id ? updated : m));
    saveMaterials(updatedList);

    // 同步关联菜品前台供售
    if (item.linkedDishId || item.linkedDishName) {
      // 【2026-11-20 菜品污染修复】兜底改空数组，缓存为空时不把演示菜单写回存储
      const storedDishes = safeGetStorage<DishItem[]>('obsidian_truck_dishes', []);
      const updatedDishes = (Array.isArray(storedDishes) ? storedDishes : []).map((dish) => {
        if ((item.linkedDishId && dish.id === item.linkedDishId) || (!item.linkedDishId && dish.name === item.linkedDishName)) {
          return {
            ...dish,
            available: nextState
          };
        }
        return dish;
      });
      safeSetStorage('obsidian_truck_dishes', updatedDishes);
      window.dispatchEvent(new CustomEvent('obsidian_dishes_updated', { detail: updatedDishes }));
    }

    window.dispatchEvent(new CustomEvent('obsidian_materials_updated', { detail: updatedList }));
    showToast(`菜品【${item.linkedDishName || item.name}】已${nextState ? '上架在售！前台食客可实时点单' : '暂停在售 (设为下架待命)'}`);
  };

  // 唤出重量出串测算器
  const handleOpenCalculatorForMaterial = (item?: MaterialItem) => {
    const mat = item || materials[0];
    if (mat) {
      setCalcModalDefaultKg(mat.currentStock > 0 ? mat.currentStock : 5);
      setCalcModalDefaultPrice(mat.pricePerKg || mat.purchasePrice || 48);
      setCalcModalDefaultName(mat.name);
    }
    setIsCalculatorOpen(true);
  };

  // 采购单全量资质溯源档案
  const handleOpenTraceRecord = (rec: PurchaseRecord) => {
    setSelectedTraceRecord(rec);
    setIsTraceModalOpen(true);
  };

  const handleUpdateTraceRecord = (updated: PurchaseRecord) => {
    const updatedList = purchaseRecords.map((r) => (r.id === updated.id ? updated : r));
    savePurchaseRecords(updatedList);
    setSelectedTraceRecord(updated);
  };

  // Create New Material
  const handleOpenCreateModal = () => {
    const nextSku = `SKU-RM-${String(materials.length + 1).padStart(3, '0')}`;
    setCreateForm({
      sku: nextSku,
      name: '',
      category: '肉类原料',
      currentStock: 0, // 遵从要求：默认在库设为0
      safetyStock: 10,
      reorderSuggestion: 20,
      unit: 'kg',
      purchasePrice: 45.0,
      storageLocation: '冷库 A-01',
      storageTempZone: '冷藏 0-4℃',
      supplier: '中粮安达直供冷链',
      supplierContact: '张经理',
      supplierPhone: '13812345678',
      supplierLeadDays: 1,
      supplierRating: 5,
      shelfLifeDays: 7,
      batchNo: `LOT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-01`,
      standardYieldRate: 0.85,
      spec: '标准真空袋装'
    });
    setIsCreateModalOpen(true);
  };

  const handleConfirmCreateMaterial = () => {
    if (!createForm.name?.trim()) {
      showToast('请输入原料品名');
      return;
    }
    const newMat: MaterialItem = {
      id: `mat-${Date.now()}`,
      sku: createForm.sku || `SKU-RM-${Date.now().toString().slice(-4)}`,
      name: createForm.name.trim(),
      category: (createForm.category as any) || '肉类原料',
      currentStock: Number(createForm.currentStock) || 0,
      safetyStock: Number(createForm.safetyStock) || 5,
      reorderSuggestion: Number(createForm.reorderSuggestion) || 10,
      unit: createForm.unit || 'kg',
      purchasePrice: Number(createForm.purchasePrice) || 0,
      storageLocation: createForm.storageLocation || '冷库 A-01',
      storageTempZone: createForm.storageTempZone || '冷藏 0-4℃',
      supplier: createForm.supplier || '自采渠道',
      supplierContact: createForm.supplierContact || '',
      supplierPhone: createForm.supplierPhone || '',
      supplierLeadDays: Number(createForm.supplierLeadDays) || 1,
      supplierRating: Number(createForm.supplierRating) || 5,
      purchaseCount: 1,
      lastPurchased: new Date().toISOString().slice(0, 10),
      status: (Number(createForm.currentStock) || 0) <= (Number(createForm.safetyStock) || 5) ? 'warning' : 'normal',
      shelfLifeDays: Number(createForm.shelfLifeDays) || 7,
      batchNo: createForm.batchNo || `LOT-${Date.now().toString().slice(-6)}`,
      standardYieldRate: Number(createForm.standardYieldRate) || 0.85,
      spec: createForm.spec || '',
      updatedAt: new Date().toISOString()
    };

    saveMaterials([newMat, ...materials]);
    globalVersionEngine.recordDataMutation({
      module: 'materials',
      entityId: newMat.id,
      entityName: newMat.name,
      actionType: 'create',
      beforeData: null,
      afterData: newMat,
      customSummary: `新增原物料档案【${newMat.name}】(${newMat.sku})`
    });
    setIsCreateModalOpen(false);
    showToast(`新原料档案 [${newMat.name}] 创建成功并已入库！`);
  };

  // Delete Material
  const handleDeleteMaterial = (id: string, name: string) => {
    const target = materials.find((m) => m.id === id);
    if (confirm(`确认删除原料档案 [${name}] 吗？`)) {
      const updated = materials.filter((m) => m.id !== id);
      if (target) {
        globalVersionEngine.recordDataMutation({
          module: 'materials',
          entityId: id,
          entityName: name,
          actionType: 'delete',
          beforeData: target,
          afterData: null,
          customSummary: `删除原物料档案【${name}】`
        });
        // 统一回收站：软删除入站（30 天保留，可恢复）
        softDeleteToRecycleBin({
          type: 'material',
          typeLabel: '原料档案',
          refId: id,
          label: name,
          snapshot: target,
          storageKey: 'obsidian_truck_materials',
          container: 'array',
          idField: 'id'
        });
      }
      saveMaterials(updated);
      showToast(`原料档案 [${name}] 已删除`);
    }
  };

  // Restock PO Actions
  const handleOpenRestock = (item: MaterialItem) => {
    setRestockModalItem(item);
    setRestockQty(item.reorderSuggestion || 20);
    setRestockPrice(item.purchasePrice || 0);
    setRestockSupplier(item.supplier || '');
    setRestockNote('按建议补货量下单');
  };

  const handleConfirmRestock = () => {
    if (!restockModalItem) return;

    const newRecord: PurchaseRecord = {
      id: `po-${Date.now()}`,
      purchaseNo: `PO-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`,
      timestamp: new Date().toLocaleString('zh-CN', { hour12: false }).slice(0, 16),
      itemName: restockModalItem.name,
      category: restockModalItem.category,
      supplier: restockSupplier,
      quantity: restockQty,
      unit: restockModalItem.unit,
      unitPrice: restockPrice,
      totalAmount: restockQty * restockPrice,
      status: 'completed',
      buyer: '李店长 (EMP-8001)',
      notes: restockNote || '快捷补货直入库'
    };

    const updatedMaterials = materials.map((m) =>
      m.id === restockModalItem.id
        ? {
            ...m,
            currentStock: m.currentStock + restockQty,
            lastPurchased: new Date().toISOString().slice(0, 10),
            status: m.currentStock + restockQty <= m.safetyStock ? ('warning' as const) : ('normal' as const),
            purchaseCount: m.purchaseCount + 1,
            purchasePrice: restockPrice,
            supplier: restockSupplier
          }
        : m
    );

    saveMaterials(updatedMaterials);
    savePurchaseRecords([newRecord, ...purchaseRecords]);
    setRestockModalItem(null);
    showToast(`补货成功！已入库 ${restockModalItem.name} +${restockQty}${restockModalItem.unit}，并生成采购单据`);
  };

  const handleCreateNewOrder = () => {
    const newRecord: PurchaseRecord = {
      id: `po-${Date.now()}`,
      purchaseNo: `PO-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`,
      timestamp: new Date().toLocaleString('zh-CN', { hour12: false }).slice(0, 16),
      itemName: newOrderForm.itemName,
      category: newOrderForm.category,
      supplier: newOrderForm.supplier,
      quantity: newOrderForm.quantity,
      unit: newOrderForm.unit,
      unitPrice: newOrderForm.unitPrice,
      totalAmount: newOrderForm.quantity * newOrderForm.unitPrice,
      status: 'in_transit',
      buyer: newOrderForm.buyer,
      notes: newOrderForm.notes,
      platformName: newOrderForm.platformName,
      procurementMethod: newOrderForm.procurementMethod,
      brand: newOrderForm.brand,
      specGramsPerPack: newOrderForm.specGramsPerPack,
      specPacksPerBox: newOrderForm.specPacksPerBox,
      specBoxes: newOrderForm.specBoxes,
      pricePerKg: newOrderForm.pricePerKg,
      destinationLocation: newOrderForm.destinationLocation,
      orderTime: new Date().toLocaleString('zh-CN', { hour12: false }).slice(0, 16),
      deliveryTime: new Date(Date.now() + 4 * 3600 * 1000).toLocaleString('zh-CN', { hour12: false }).slice(0, 16),
      standardCode: newOrderForm.standardCode,
      productionDate: new Date().toISOString().slice(0, 10),
      flavor: newOrderForm.flavor,
      productForm: newOrderForm.productForm,
      storageMethod: newOrderForm.storageMethod
    };

    savePurchaseRecords([newRecord, ...purchaseRecords]);
    setIsNewOrderModalOpen(false);
    showToast(`采购订单已下发至平台/合作商 [${newOrderForm.platformName || newOrderForm.supplier}]，状态：在途冷链配送`);
  };

  return (
    <div id="material-view" className="bg-page-bg rounded-console p-space-md space-y-space-md font-label-sm text-text-prominent">
      {/* 1. Header — 与「菜品沽清」母版 ConsoleTopDeck 同构 */}
      <section className="w-full bg-card-bg px-space-md sm:px-space-lg py-space-md border border-border-main rounded-console">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-space-md">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center gap-space-sm flex-wrap">
              <h1 className="font-headline-lg-mobile lg:font-headline-lg text-text-prominent uppercase tracking-tight font-bold">
                原料库存控制台
              </h1>
              <div className="flex items-center gap-1.5 px-2 py-0.5 border rounded-console bg-signal-live-surface border-signal-live-border">
                <span className="w-2 h-2 rounded-full animate-pulse bg-signal-live" />
                <span className="font-label-micro uppercase font-bold tracking-wider text-signal-live-text">LIVE</span>
              </div>
              <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary uppercase">
                v1.6-STOCK
              </span>
              <span className="font-label-micro text-text-muted uppercase hidden sm:inline">
                SYS_REF: RM-INVENTORY-CORE
              </span>
            </div>
            <p className="font-label-sm text-text-body tracking-normal">
              原料档案 · 安全库存 · 临期预警 · 供应商直管控制面板 — 累计采购 ¥{totalSpend.toFixed(0)} · 在途 {inTransitCount} 单 · 供应商 {allSuppliers.length} 家
            </p>
          </div>

          <div className="flex items-center gap-space-sm flex-wrap">
            <div className="flex items-center gap-2 px-space-md py-1.5 border rounded-console bg-card-bg border-border-main">
              <Boxes className="w-3.5 h-3.5 shrink-0 text-slate-blue" strokeWidth={2} />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">TOTAL SKU</span>
                <span className="font-label-md font-bold mt-0.5 text-text-prominent">
                  {materials.length}
                  <span className="font-label-micro font-normal text-text-muted ml-1">种原料</span>
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 px-space-md py-1.5 border rounded-console bg-signal-live-surface border-signal-live-border-strong">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-signal-live" strokeWidth={2} />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-signal-live-strong">ACTIVE LISTED</span>
                <span className="font-label-md font-bold mt-0.5 text-signal-live-text">
                  {materials.filter((m) => m.isOnSale).length} 项
                  <span className="font-label-micro font-normal text-text-muted ml-1">在售</span>
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 px-space-md py-1.5 border rounded-console bg-signal-critical-surface border-signal-critical-border">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-signal-critical" strokeWidth={2} />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-signal-critical-strong">LOW STOCK</span>
                <span className="font-label-md font-bold mt-0.5 text-signal-critical-text">
                  {String(lowStockCount).padStart(2, '0')} 项
                  <span className="font-label-micro font-normal text-text-muted ml-1">低于安全线</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-space-md pt-space-sm flex flex-wrap items-center justify-between gap-space-sm bg-page-bg border border-border-main p-space-xs rounded-console">
          <span className="font-label-micro text-text-muted uppercase tracking-wider pl-1">
            原料模板化 · 零在库模式运行中
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              id="btn-open-material-templates"
              type="button"
              onClick={() => setIsTemplateModalOpen(true)}
              title="原料模板库"
              className="flex items-center justify-center w-8 h-8 rounded-console border transition-colors cursor-pointer bg-card-bg border-border-main text-slate-blue hover:bg-slate-blue-bg"
            >
              <Sparkles className="w-4 h-4" strokeWidth={1.9} />
            </button>
            <button
              id="btn-download-material-templates"
              type="button"
              onClick={handleDownloadTemplateJson}
              title="下载模板 JSON"
              className="flex items-center justify-center w-8 h-8 rounded-console border transition-colors cursor-pointer bg-card-bg border-border-main text-slate-blue hover:bg-slate-blue-bg"
            >
              <Download className="w-4 h-4" strokeWidth={1.9} />
            </button>
            <button
              id="btn-reset-stock-zero"
              type="button"
              onClick={handleResetAllStockToZero}
              title="在库归零"
              className="flex items-center justify-center w-8 h-8 rounded-console border transition-colors cursor-pointer bg-card-bg border-status-terracotta-border text-status-terracotta hover:bg-status-terracotta-bg"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={1.9} />
            </button>
            <button
              id="btn-open-skewer-processing"
              type="button"
              onClick={() => handleOpenProcessingForMaterial()}
              title="穿串在售台账"
              className="flex items-center justify-center w-8 h-8 rounded-console border transition-colors cursor-pointer bg-card-bg border-border-main text-text-secondary hover:bg-page-bg"
            >
              <Flame className="w-4 h-4" strokeWidth={1.9} />
            </button>
            <button
              id="btn-open-weight-calculator"
              type="button"
              onClick={() => handleOpenCalculatorForMaterial()}
              title="除算测算器"
              className="flex items-center justify-center w-8 h-8 rounded-console border transition-colors cursor-pointer bg-card-bg border-border-main text-text-secondary hover:bg-page-bg"
            >
              <Scale className="w-4 h-4" strokeWidth={1.9} />
            </button>
            <button
              id="btn-create-new-material-archive"
              type="button"
              onClick={handleOpenCreateModal}
              className="flex items-center gap-1.5 h-8 px-2.5 rounded-console border border-border-main bg-card-bg text-text-secondary hover:bg-page-bg transition-colors cursor-pointer text-[11px] font-bold"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
              <span>新建原料</span>
            </button>
            <button
              id="btn-create-new-purchase-order"
              type="button"
              onClick={() => setIsNewOrderModalOpen(true)}
              className="flex items-center justify-center w-8 h-8 rounded-console border border-transparent transition-colors cursor-pointer bg-dark-container text-accent-orange hover:bg-dark-container-hover"
              title="下发新采购单"
            >
              <ShoppingCart className="w-4 h-4" strokeWidth={1.9} />
            </button>
          </div>
        </div>
      </section>

      {/* 1.5 Template & Zero-Stock Status Notice */}
      <div className="bg-page-bg border border-border-main rounded-console p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5">
          <div className="w-7 h-7 rounded-console bg-card-bg border border-border-main text-[#8f4d00] flex items-center justify-center shrink-0">
            <Layers className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-label-md font-bold text-text-prominent">标准原料模板化与零在库模式已启用</span>
              <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-[#fdf6e3] text-[#7a4200] border border-[#ecd9a8]">
                实际在库设为0 · 待商家手动上架
              </span>
            </div>
            <p className="font-label-sm text-text-secondary mt-0.5 font-normal">
              所有原料档案及安全库存参数已抽象为标准化模板。当前在库实际库存已归零，请点击【原料模板库】调配档案，或点击卡片上的【手动入库上架】录入实物到货。
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={() => setIsTemplateModalOpen(true)}
            className="px-2.5 py-1 bg-card-bg border border-border-main hover:bg-page-bg text-text-prominent rounded-console text-xs font-normal flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Sparkles className="w-3 h-3 text-[#a85b00]" />
            <span>打开原料模板库</span>
          </button>
          <button
            type="button"
            onClick={handleResetAllStockToZero}
            className="px-2.5 py-1 bg-card-bg border border-border-main hover:bg-page-bg text-text-secondary rounded-console text-xs font-normal flex items-center gap-1 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3 h-3 text-[#8f4d00]" />
            <span>一键归零</span>
          </button>
        </div>
      </div>

      {/* 2. Key Metrics Bench — 与母版 ConsoleMetricsDeck 同构 */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-space-md">
        {/* 卡 1 · 原料档案矩阵 */}
        <div className="bg-card-bg p-space-md border border-border-main flex flex-col justify-between relative overflow-hidden rounded-console">
          <div className="flex items-start justify-between gap-space-sm">
            <div className="flex flex-col min-w-0">
              <span className="font-label-micro uppercase tracking-wider font-bold text-text-muted">
                RAW MATERIAL REGISTRY
              </span>
              <span className="font-headline-sm text-text-prominent font-bold mt-0.5">原料档案矩阵</span>
            </div>
            <span className="font-label-micro px-2 py-0.5 bg-page-bg border border-border-main text-text-prominent font-bold rounded-console shrink-0">
              TOTAL {materials.length}
            </span>
          </div>
          <div className="my-space-md flex items-baseline gap-2">
            <span className="font-headline-lg text-[32px] leading-none text-text-prominent font-bold">
              {materials.length}
            </span>
            <span className="font-label-sm text-text-body">种活跃档案</span>
            <span className="font-label-micro text-text-muted ml-auto">
              {new Set(materials.map((m) => m.category)).size} 大品类库
            </span>
          </div>
          <div className="space-y-1.5 pt-space-xs">
            <div className="flex justify-between font-label-micro text-text-muted">
              <span>在售覆盖率 (LISTED)</span>
              <span className="font-bold text-text-prominent">
                {materials.length > 0 ? Math.round((materials.filter((m) => m.isOnSale).length / materials.length) * 100) : 0}% REG
              </span>
            </div>
            <div className="w-full bg-page-bg border border-border-main h-2 overflow-hidden rounded-console">
              <div
                className="h-full bg-dark-container"
                style={{ width: `${materials.length > 0 ? (materials.filter((m) => m.isOnSale).length / materials.length) * 100 : 0}%` }}
              />
            </div>
            <div className="flex justify-between font-label-micro text-text-muted pt-0.5">
              <span>模板库 {STANDARD_MATERIAL_TEMPLATES.length} 项</span>
              <span>供应商 {allSuppliers.length} 家</span>
            </div>
          </div>
        </div>

        {/* 卡 2 · 在库与在售监控 */}
        <div className="bg-card-bg p-space-md border border-border-main flex flex-col justify-between relative overflow-hidden rounded-console">
          <div className="flex items-start justify-between gap-space-sm">
            <div className="flex flex-col min-w-0">
              <span className="font-label-micro uppercase tracking-wider font-bold text-signal-live-text">
                STOCK LIVE MONITOR
              </span>
              <span className="font-headline-sm text-text-prominent font-bold mt-0.5">在库与在售监控</span>
            </div>
            <div className="flex items-center gap-1 px-2 py-0.5 border rounded-console bg-signal-live-surface border-signal-live-border-strong shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-signal-live" />
              <span className="font-label-micro font-bold uppercase text-signal-live-strong">
                ACTIVE {materials.length > 0 ? Math.round((materials.filter((m) => m.currentStock > 0).length / materials.length) * 100) : 0}%
              </span>
            </div>
          </div>
          <div className="my-space-md flex items-baseline gap-2">
            <span className="font-headline-lg text-[32px] leading-none font-bold text-signal-live-text">
              {materials.filter((m) => m.currentStock > 0).length}
            </span>
            <span className="font-label-sm text-text-body">项在库有量</span>
            <span className="font-label-micro ml-auto font-semibold text-signal-live-text">
              在售 {materials.filter((m) => m.isOnSale).length} 项 · RTK OK
            </span>
          </div>
          <div className="space-y-1.5 pt-space-xs">
            <div className="flex justify-between font-label-micro text-text-muted">
              <span>在库 (Stock) {materials.filter((m) => m.currentStock > 0).length}/{materials.length}</span>
              <span className="font-bold text-signal-live-text">
                库存充裕 {materials.filter((m) => m.currentStock > m.safetyStock).length}/{materials.length}
              </span>
            </div>
            <div className="w-full bg-page-bg border border-border-main h-2 overflow-hidden rounded-console">
              <div
                className="h-full bg-signal-live"
                style={{ width: `${materials.length > 0 ? (materials.filter((m) => m.currentStock > 0).length / materials.length) * 100 : 0}%` }}
              />
            </div>
            <div className="flex justify-between font-label-micro text-text-body">
              <span>累计采购支出 ¥{totalSpend.toFixed(0)}</span>
              <span>采购单据 {purchaseRecords.length} 笔</span>
            </div>
          </div>
        </div>

        {/* 卡 3 · 低库存告警 */}
        <div className="bg-card-bg p-space-md border border-border-main flex flex-col justify-between relative overflow-hidden rounded-console">
          <div className="flex items-start justify-between gap-space-sm">
            <div className="flex flex-col min-w-0">
              <span className="font-label-micro uppercase tracking-wider font-bold text-signal-critical-text">
                SUPPLY DEPLETION ALERT
              </span>
              <span className="font-headline-sm text-text-prominent font-bold mt-0.5">低库存告警</span>
            </div>
            <div className="flex items-center gap-1 px-2 py-0.5 border rounded-console bg-signal-critical-surface border-signal-critical-border shrink-0">
              <span className="w-1.5 h-1.5 rounded-full animate-ping bg-signal-critical" />
              <span className="font-label-micro font-bold uppercase text-signal-critical-strong">
                {lowStockCount > 0 ? 'OUT OF STOCK' : 'ALL CLEAR'}
              </span>
            </div>
          </div>
          <div className="my-space-md flex items-baseline gap-2">
            <span className="font-headline-lg text-[32px] leading-none font-bold text-signal-critical">
              {String(lowStockCount).padStart(2, '0')}
            </span>
            <span className="font-label-sm text-text-body">项急需补库</span>
            <span className="font-label-micro font-bold ml-auto text-signal-critical-text">
              {lowStockCount > 0 ? 'CRITICAL INTERVENTION' : 'NOMINAL'}
            </span>
          </div>
          <div className="space-y-1.5 pt-space-xs">
            <div className="flex justify-between font-label-micro text-text-muted gap-2">
              <span className="truncate">
                缺料涉及品类:{' '}
                {Array.from(
                  materials
                    .filter((m) => m.currentStock <= m.safetyStock)
                    .reduce((acc, m) => {
                      acc.set(m.category, (acc.get(m.category) || 0) + 1);
                      return acc;
                    }, new Map<string, number>())
                )
                  .slice(0, 3)
                  .map(([name, count]) => `${name}(${count})`)
                  .join('，') || '暂无缺口'}
              </span>
              <span className="font-bold text-signal-critical-text shrink-0">{inTransitCount} 单在途</span>
            </div>
            <div className="w-full bg-page-bg border border-border-main h-2 overflow-hidden rounded-console">
              <div
                className="h-full bg-signal-critical"
                style={{ width: `${Math.max((lowStockCount / Math.max(1, materials.length)) * 100, lowStockCount > 0 ? 4 : 0)}%` }}
              />
            </div>
            <div className="flex justify-between font-label-micro text-text-body gap-2">
              <span className="truncate">供应商直送补货通道已就绪</span>
              <span
                className="underline cursor-pointer text-slate-blue hover:text-text-prominent font-semibold shrink-0"
                onClick={() => setIsNewOrderModalOpen(true)}
              >
                下发采购单 →
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Filter Deck — 与母版 ConsoleFilterDeck 同构 */}
      <div className="bg-card-bg rounded-console p-space-md border border-border-main space-y-space-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            {/* Categories Horizontal Scroll */}
            <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0 hide-scrollbar w-full sm:w-auto">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-space-md py-1.5 rounded-console font-label-sm tracking-tight whitespace-nowrap transition-colors cursor-pointer shrink-0 border ${
                    selectedCategory === cat
                      ? 'bg-dark-container text-white border-dark-container font-bold'
                      : 'bg-card-bg text-text-secondary border-border-main hover:border-text-muted hover:text-text-prominent'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 hide-scrollbar">
              {['全部', '预警补充', '采购在途', '库存充裕'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSelectedStatus(st)}
                  className={`px-space-md py-1.5 rounded-console font-label-sm tracking-tight whitespace-nowrap transition-colors cursor-pointer shrink-0 border ${
                    selectedStatus === st
                      ? 'bg-dark-container text-white border-dark-container font-bold'
                      : 'bg-card-bg text-text-secondary border-border-main hover:border-text-muted hover:text-text-prominent'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {/* Search — 母版 56px 浮标搜索台 */}
            <div className="flex-1 sm:w-72">
              <div className="relative h-14 bg-card-bg border border-border-main hover:border-slate-blue-border rounded-console transition-colors">
                <span className="absolute left-space-md top-2 font-label-micro text-text-muted uppercase tracking-wider leading-tight pointer-events-none z-10">
                  KEYWORD / CODE SEARCH
                </span>
                <Search className="w-3.5 h-3.5 text-text-muted absolute left-space-md bottom-2.5 pointer-events-none" />
                <input
                  type="text"
                  placeholder="搜索品名/编码/合作商/库位..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="absolute inset-0 w-full h-full pt-5 pb-1.5 pl-9 pr-space-md bg-transparent font-label-sm font-bold text-text-prominent placeholder:text-text-muted focus:outline-none rounded-console"
                />
              </div>
            </div>

            {/* View Mode Toggle — 母版 ViewToggleGroup 规格 */}
            <div className="flex items-center gap-0.5 bg-card-bg p-0.5 rounded-console border border-border-main shrink-0 self-end">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`flex items-center justify-center w-7 h-7 rounded-console transition cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-dark-container text-white shadow-console-1'
                    : 'text-text-secondary hover:text-text-prominent hover:bg-page-bg'
                }`}
                title="卡片拓扑视图"
                aria-pressed={viewMode === 'grid'}
              >
                <LayoutGrid className="w-4 h-4" strokeWidth={1.9} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`flex items-center justify-center w-7 h-7 rounded-console transition cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-dark-container text-white shadow-console-1'
                    : 'text-text-secondary hover:text-text-prominent hover:bg-page-bg'
                }`}
                title="表格视图"
                aria-pressed={viewMode === 'table'}
              >
                <List className="w-4 h-4" strokeWidth={1.9} />
              </button>
            </div>
          </div>
        </div>

        {/* Supplier Filter Strip — 母版快筛胶囊矩阵 */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-1 pb-0.5 border-t border-border-main font-label-micro hide-scrollbar">
          <span className="text-text-muted shrink-0 font-bold uppercase tracking-wider flex items-center gap-1">
            <Building2 className="w-3 h-3 text-[#3f4a5b]" />
            <span>合作供应商</span>
          </span>
          <button
            type="button"
            onClick={() => setSelectedSupplierFilter('全部')}
            className={`px-2 py-1 rounded-console uppercase tracking-wider transition-colors shrink-0 border font-bold cursor-pointer ${
              selectedSupplierFilter === '全部'
                ? 'bg-dark-container text-white border-dark-container'
                : 'text-text-secondary border-border-main hover:bg-page-bg hover:text-text-prominent'
            }`}
          >
            全部合作商 ({allSuppliers.length})
          </button>
          {allSuppliers.map((sup) => (
            <button
              key={sup}
              type="button"
              onClick={() => setSelectedSupplierFilter(sup)}
              className={`px-2 py-1 rounded-console uppercase tracking-wider transition-colors shrink-0 border cursor-pointer ${
                selectedSupplierFilter === sup
                  ? 'bg-dark-container text-white border-dark-container font-bold'
                  : 'text-text-secondary bg-page-bg border-border-main hover:bg-card-bg hover:text-text-prominent'
              }`}
            >
              {sup}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Main Content — 与母版 ConsoleMatrix 同构：外框 + Meta Deck + 内容区 */}
      <div className="bg-card-bg rounded-console border border-border-main overflow-hidden">
        {/* 4a. Grid Meta Deck Bar */}
        <div className="px-space-md py-space-sm bg-page-bg border-b border-border-main flex flex-wrap items-center justify-between gap-space-sm">
          <div className="flex items-center gap-space-sm min-w-0">
            <span className="font-label-micro text-text-prominent font-bold uppercase tracking-wider truncate">
              {viewMode === 'grid'
                ? 'MATERIAL TOPOLOGY // 原料库存拓扑档案'
                : 'PURCHASE FLOW // 采购履约流水矩阵'}
            </span>
            <span className="font-label-micro px-1.5 py-0.2 bg-card-bg border border-border-main text-text-secondary rounded-console shrink-0">
              {viewMode === 'grid'
                ? `SCHEMA: RM-STOCK-V6 · ${filteredMaterials.length} NODES`
                : `SCHEMA: PO-LEDGER-V3 · ${purchaseRecords.length} ROWS`}
            </span>
          </div>
          <div className="flex items-center gap-space-md">
            <span className="font-label-micro text-text-muted uppercase">
              SYNC:{' '}
              <span className={lowStockCount > 0 ? 'text-signal-critical font-bold' : 'text-status-olive font-bold'}>
                {lowStockCount > 0 ? `${lowStockCount} ALERTS` : '100% OK'}
              </span>
            </span>
            <span className="font-label-micro text-text-light-mono uppercase hidden sm:inline">
              {viewMode === 'grid' ? 'MODE: 卡片拓扑 (CARD)' : 'MODE: 表格视图 (TABLE)'}
            </span>
          </div>
        </div>

        {/* 空态兜底：与母版一致，避免筛选命中 0 条时整片空白 */}
        {viewMode === 'grid' && filteredMaterials.length === 0 && (
          <div className="p-space-xl text-center flex flex-col items-center gap-space-sm">
            <div className="w-10 h-10 rounded-[2px] border border-border-main bg-page-bg flex items-center justify-center">
              <Package className="w-5 h-5 text-text-muted" strokeWidth={1.6} />
            </div>
            <h3 className="font-headline-sm text-text-prominent font-semibold">未检索到符合条件的原料记录</h3>
            <p className="font-label-sm text-text-muted">
              当前筛选条件命中 0 条记录（全库 {materials.length} 项候选）· 建议调整关键词或重置筛选
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
                setSelectedSupplierFilter('全部');
              }}
              className="mt-1 px-space-md py-1.5 bg-dark-container text-white rounded-[2px] font-label-micro uppercase font-medium hover:bg-dark-container-hover transition-colors cursor-pointer"
            >
              重置全部筛选条件
            </button>
          </div>
        )}

      {viewMode === 'grid' ? (
        /* Mode A: Material Cards Grid with Full Editing & Quick Actions */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-space-md p-space-md console-view-fade-in">
          {filteredMaterials.map((mat) => {
            const isLow = mat.currentStock <= mat.safetyStock;
            const isZero = mat.currentStock === 0;
            return (
              <article
                key={mat.id}
                className={`relative bg-card-bg rounded-console border flex flex-col justify-between overflow-hidden transition-colors ${
                  isLow
                    ? 'border-signal-critical-border hover:border-signal-critical'
                    : 'border-border-main hover:border-text-muted'
                }`}
              >
                {/* 左侧状态信号条 — 母版语义色 */}
                <span
                  aria-hidden
                  className={`absolute left-0 top-0 bottom-0 w-[3px] ${
                    isZero ? 'bg-signal-critical' : isLow ? 'bg-status-terracotta' : 'bg-status-olive'
                  }`}
                />
                <div className="p-space-md pl-[calc(var(--spacing-space-md)+3px)] space-y-space-sm">
                  {/* Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 flex-wrap">
                        <span className="tabular-nums font-label-micro text-text-secondary bg-page-bg border border-border-main px-1.5 py-0.2 rounded-[2px] shrink-0">
                          {mat.sku}
                        </span>
                        <span className="px-1.5 py-0.2 rounded-[2px] bg-dark-container text-white font-label-micro font-bold uppercase tracking-wider shrink-0">
                          {mat.category}
                        </span>
                        {mat.storageTempZone && (
                          <span className="px-1.5 py-0.2 rounded-[2px] bg-page-bg text-text-secondary border border-border-main font-label-micro flex items-center gap-0.5 font-bold uppercase tracking-wider shrink-0">
                            <Thermometer className="w-2.5 h-2.5" />
                            <span>{mat.storageTempZone}</span>
                          </span>
                        )}
                      </div>
                      <h3 className="font-headline-sm text-text-prominent font-bold mt-1 truncate">
                        {mat.name}
                      </h3>
                      {mat.spec && (
                        <span className="font-label-micro text-text-muted uppercase tracking-tight block truncate">
                          {mat.spec}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={`flex items-center gap-1 px-1.5 py-0.5 rounded-console border ${
                          isZero
                            ? 'bg-signal-critical-surface border-signal-critical-border'
                            : isLow
                            ? 'bg-status-terracotta-bg border-status-terracotta-border'
                            : 'bg-status-olive-bg border-status-olive-border'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isZero ? 'bg-signal-critical' : isLow ? 'bg-status-terracotta' : 'bg-status-olive'
                          }`}
                        />
                        <span
                          className={`font-label-micro font-bold uppercase tracking-wider ${
                            isZero
                              ? 'text-signal-critical-strong'
                              : isLow
                              ? 'text-status-terracotta'
                              : 'text-status-olive'
                          }`}
                        >
                          {isZero ? '断料' : isLow ? '低库存' : '充裕'}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(mat)}
                        className="w-6 h-6 rounded-console text-text-secondary hover:text-text-prominent hover:bg-page-bg border border-transparent hover:border-border-main transition-colors cursor-pointer flex items-center justify-center"
                        title="修改原料与安全库存信息"
                      >
                        <Edit2 className="w-3 h-3 text-slate-blue" />
                      </button>
                    </div>
                  </div>

                  {/* Stock Gauge & Quick +/- Adjuster */}
                  <div className="border-t border-border-main pt-2 space-y-1.5">
                    {/* Zero Stock Manual On-Shelf Prompt */}
                    {mat.currentStock === 0 && (
                      <div className="flex items-center justify-between gap-2 pb-0.5">
                        <div className="flex items-center gap-1.5 font-label-micro uppercase tracking-wider text-status-terracotta font-bold">
                          <span className="w-1.5 h-1.5 rounded-full bg-status-terracotta shrink-0" />
                          <span>零库存 · 待上架</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenStockIn(mat)}
                          className="px-2 py-0.5 bg-card-bg border border-status-terracotta-border hover:bg-status-terracotta-bg text-status-terracotta font-label-micro font-bold uppercase tracking-wider rounded-console flex items-center gap-1 cursor-pointer transition-colors active:scale-95"
                        >
                          <PackageCheck className="w-3 h-3" />
                          <span>手动上架</span>
                        </button>
                      </div>
                    )}

                    <div className="flex items-center justify-between">
                      <span className="font-label-micro uppercase tracking-wider text-text-muted font-bold">当前在库存量 ON HAND</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleInlineStockChange(mat.id, -1)}
                          className="w-5 h-5 rounded-[2px] bg-card-bg border border-border-main text-text-secondary hover:bg-page-bg hover:border-text-muted flex items-center justify-center tabular-nums font-medium cursor-pointer transition-colors active:scale-95"
                          title="快速扣减 1 单位"
                        >
                          -
                        </button>
                        <span
                          className={`font-label-md tabular-nums font-bold ${
                            isZero ? 'text-signal-critical' : isLow ? 'text-status-terracotta' : 'text-text-prominent'
                          }`}
                        >
                          {mat.currentStock} {mat.unit}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleInlineStockChange(mat.id, 1)}
                          className="w-5 h-5 rounded-[2px] bg-card-bg border border-border-main text-text-secondary hover:bg-page-bg hover:border-text-muted flex items-center justify-center tabular-nums font-medium cursor-pointer transition-colors active:scale-95"
                          title="快速增加 1 单位"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenAdjust(mat)}
                          className="ml-1 font-label-micro text-slate-blue hover:text-text-prominent hover:underline cursor-pointer font-bold uppercase tracking-wider"
                        >
                          盘点校准
                        </button>
                      </div>
                    </div>

                    <div className="w-full bg-page-bg border border-border-main h-1.5 rounded-[1px] overflow-hidden">
                      <div
                        className={`h-full transition-all duration-slow ${
                          isZero ? 'bg-signal-critical' : isLow ? 'bg-status-terracotta' : 'bg-status-olive'
                        }`}
                        style={{
                          width: `${Math.min(100, (mat.currentStock / Math.max(1, mat.safetyStock * 2)) * 100)}%`
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between font-label-micro uppercase tracking-wider text-text-muted">
                      <span className="flex items-center gap-1">
                        <span>安全线 SAFETY</span>
                        <strong className="text-status-terracotta tabular-nums font-bold">{mat.safetyStock} {mat.unit}</strong>
                      </span>
                      <span>建议补货 +{mat.reorderSuggestion} {mat.unit}</span>
                    </div>
                  </div>

                  {/* Skewer Processing & On-Sale Status Strip */}
                  <div className="border-t border-border-main pt-space-sm space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div
                        onClick={() => handleOpenProcessingForMaterial(mat, 'isFinishedSkewer')}
                        className="flex items-center gap-1 font-label-micro uppercase tracking-wider font-bold text-text-secondary hover:text-accent-orange cursor-pointer group min-w-0"
                        title="点击修改原料形态定义 (免穿制成品或手工穿制)"
                      >
                        <Flame className="w-3.5 h-3.5 text-accent-orange shrink-0" />
                        <span className="group-hover:underline truncate">串串成品 & 菜品状态</span>
                        <span className="px-1 py-0.2 rounded-[2px] bg-accent-orange-bg text-accent-orange shrink-0">
                          {mat.isFinishedSkewer ? '成品串' : '手工鲜穿'}
                        </span>
                        <Edit3 className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 text-accent-orange transition-opacity shrink-0" />
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleOnSale(mat)}
                          className={`px-1.5 py-0.5 rounded-console border font-label-micro font-bold uppercase tracking-wider cursor-pointer transition flex items-center gap-1 ${
                            mat.isOnSale
                              ? 'bg-status-olive-bg border-status-olive-border text-status-olive hover:bg-card-bg'
                              : 'bg-page-bg border-border-main text-text-muted hover:text-text-prominent'
                          }`}
                          title="点击快速切换菜品前台在售/下架状态"
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${mat.isOnSale ? 'bg-status-olive' : 'bg-text-muted'}`} />
                          <span>{mat.isOnSale ? '在售上架' : '待命下架'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenProcessingForMaterial(mat, 'isOnSale')}
                          className="font-label-micro text-text-muted hover:text-text-prominent underline cursor-pointer p-0.5"
                          title="在弹窗中修改在售上架与前台联动参数"
                        >
                          详设
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-space-sm">
                      <div 
                        onClick={() => handleOpenProcessingForMaterial(mat, 'yieldSkewerCount')}
                        className="flex items-center justify-between py-0.5 cursor-pointer transition-colors group"
                        title="点击修改制成串数并高亮定位"
                      >
                        <span className="text-text-secondary group-hover:text-text-prominent flex items-center gap-0.5 font-normal">
                          <span>制成串数:</span>
                          <Edit3 className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 text-text-secondary transition-opacity" />
                        </span>
                        <strong className="tabular-nums text-text-prominent group-hover:underline font-semibold">{mat.yieldSkewerCount || 0} 串</strong>
                      </div>
                      <div 
                        onClick={() => handleOpenProcessingForMaterial(mat, 'skewerLocation')}
                        className="flex items-center justify-between py-0.5 cursor-pointer transition-colors group"
                        title="点击修改摆放库位与温区"
                      >
                        <span className="text-text-secondary group-hover:text-text-prominent flex items-center gap-0.5 font-normal">
                          <span>摆放位置:</span>
                          <Edit3 className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 text-text-secondary transition-opacity" />
                        </span>
                        <span className="text-text-prominent font-normal truncate max-w-[85px] group-hover:underline" title={mat.skewerLocation || mat.storageLocation}>
                          {mat.skewerLocation || mat.storageLocation || '冷库 A-01'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-0.5 font-label-micro text-text-muted">
                      <div 
                        onClick={() => handleOpenProcessingForMaterial(mat, 'usedQuantity')}
                        className="flex items-center gap-1 hover:bg-card-bg px-1 py-0.5 rounded-console cursor-pointer transition-colors group"
                        title="点击修改原料投料用量及扣料设置"
                      >
                        <span className="group-hover:text-text-prominent">投料情况:</span>
                        <strong className="group-hover:underline text-text-prominent font-medium">
                          {mat.isUsed ? `已投用 ${(mat.usedQuantity || 0)} ${mat.unit}` : '未投料制作'}
                        </strong>
                        <Edit3 className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 text-text-secondary transition-opacity" />
                      </div>
                      <div 
                        onClick={() => handleOpenProcessingForMaterial(mat, 'linkedDishName')}
                        className="text-slate-blue hover:text-text-prominent truncate max-w-[150px] cursor-pointer transition-colors flex items-center gap-1 group font-label-micro font-bold"
                        title={`点击切换或新增联动商品 (当前: ${mat.linkedDishName || '尚未绑定'})`}
                      >
                        <span className="truncate group-hover:underline">
                          联动: {mat.linkedDishName || '点击绑定商品'}
                        </span>
                        <Edit3 className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 text-slate-blue shrink-0" />
                      </div>
                    </div>
                  </div>

                  {/* Procurement Specs & kg Calculation Strip */}
                  <div className="border-t border-border-main pt-2 space-y-1">
                    <div 
                      onClick={() => handleOpenEdit(mat, 'brand')}
                      className="flex items-center justify-between text-text-secondary hover:bg-card-bg px-1.5 py-0.5 rounded-console cursor-pointer transition-colors group"
                      title="点击修改品牌规格并高亮定位"
                    >
                      <span className="flex items-center gap-1 font-normal group-hover:text-text-prominent">
                        <ShoppingBag className="w-3 h-3 text-text-secondary" />
                        <span>品牌规格:</span>
                        <Edit3 className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 text-text-secondary transition-opacity" />
                      </span>
                      <span className="font-medium text-text-prominent group-hover:underline">
                        {mat.brand || '自选优选'}
                      </span>
                    </div>

                    <div 
                      onClick={() => handleOpenEdit(mat, 'specPackaging')}
                      className="text-text-prominent tabular-nums bg-card-bg hover:bg-page-bg p-1 rounded-console border border-border-main flex items-center justify-between cursor-pointer transition-colors group"
                      title="点击修改克重、每箱包数与采购件数并高亮定位"
                    >
                      <span className="group-hover:text-text-prominent flex items-center gap-1 font-normal text-text-secondary">
                        <span>{mat.specGramsPerPack || 500}g × {mat.specPacksPerBox || 20}包 × {mat.specBoxes || 2}件</span>
                        <Edit3 className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 text-text-secondary transition-opacity" />
                      </span>
                      <span className="text-status-olive font-semibold group-hover:underline">
                        ≈ {(mat.specCalculatedKg || mat.currentStock || 0)}kg
                      </span>
                    </div>

                    <div 
                      onClick={() => handleOpenEdit(mat, 'pricePerKg')}
                      className="flex items-center justify-between pt-0.5 hover:bg-card-bg px-1.5 py-0.5 rounded-console cursor-pointer transition-colors group"
                      title="点击修改折合公斤单价并高亮定位"
                    >
                      <span className="text-text-secondary group-hover:text-text-prominent flex items-center gap-0.5 font-normal">
                        <span>折合公斤价:</span>
                        <Edit3 className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 text-text-secondary transition-opacity" />
                      </span>
                      <span className="tabular-nums font-semibold text-status-olive text-xs group-hover:underline">
                        ¥{(mat.pricePerKg || mat.purchasePrice).toFixed(2)} <span className="text-[10px] text-text-secondary font-normal">/kg</span>
                      </span>
                    </div>

                    <div 
                      onClick={() => handleOpenEdit(mat, 'platformName')}
                      className="flex items-center justify-between text-[10px] text-text-secondary pt-0.5 border-t border-border-main hover:bg-card-bg px-1.5 py-0.5 rounded-console cursor-pointer transition-colors group font-normal"
                      title="点击修改采购渠道平台与执行标准号并高亮定位"
                    >
                      <span className="truncate max-w-[120px] group-hover:text-text-prominent group-hover:underline flex items-center gap-0.5">
                        <span>{mat.platformName || '美菜网'} ({mat.procurementMethod || '平台采购'})</span>
                        <Edit3 className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 text-text-secondary transition-opacity" />
                      </span>
                      <span className="tabular-nums text-text-secondary group-hover:text-text-prominent group-hover:underline">{mat.standardCode || 'GB/T 20575'}</span>
                    </div>
                  </div>

                  {/* Supplier & Price Details */}
                  <div className="border-t border-border-main pt-2 space-y-0.5 font-label-micro text-text-secondary">
                    <div 
                      onClick={() => handleOpenEdit(mat, 'supplier')}
                      className="flex items-center justify-between hover:bg-page-bg px-1.5 py-0.5 rounded-console cursor-pointer transition-colors group"
                      title="点击修改合作供应商名称并高亮定位"
                    >
                      <span className="text-text-secondary group-hover:text-text-prominent flex items-center gap-1">
                        <span>合作供应商:</span>
                        <Edit3 className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 text-text-secondary transition-opacity" />
                      </span>
                      <span className="text-text-prominent font-normal truncate max-w-[150px] flex items-center gap-1 group-hover:text-text-prominent group-hover:underline" title={mat.supplier}>
                        <Building2 className="w-3 h-3 text-[#3f4a5b] shrink-0" />
                        <span className="truncate">{mat.supplier || '自选优选直供'}</span>
                      </span>
                    </div>

                    <div 
                      onClick={() => handleOpenEdit(mat, 'supplierContact')}
                      className="flex items-center justify-between text-[10.5px] hover:bg-page-bg px-1.5 py-0.5 rounded-console cursor-pointer transition-colors group"
                      title="点击修改对接联系人与电话并高亮定位"
                    >
                      <span className="text-text-secondary group-hover:text-text-prominent flex items-center gap-1">
                        <span>对接联系人:</span>
                        <Edit3 className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 text-text-secondary transition-opacity" />
                      </span>
                      <span className="text-text-prominent flex items-center gap-1 group-hover:text-text-prominent group-hover:underline">
                        <span>{mat.supplierContact || '点击设置联系人'}</span>
                        {mat.supplierPhone ? (
                          <span className="tabular-nums text-[10px] text-text-secondary">({mat.supplierPhone})</span>
                        ) : null}
                      </span>
                    </div>

                    <div 
                      onClick={() => handleOpenEdit(mat, 'storageTempZone')}
                      className="flex items-center justify-between text-[10.5px] hover:bg-page-bg px-1.5 py-0.5 rounded-console cursor-pointer transition-colors group"
                      title="点击修改存储温区并高亮定位"
                    >
                      <span className="text-text-secondary group-hover:text-text-prominent flex items-center gap-1">
                        <span>存储温区:</span>
                        <Edit3 className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 text-text-secondary transition-opacity" />
                      </span>
                      <span className="text-text-prominent truncate max-w-[140px] group-hover:text-text-prominent group-hover:underline">
                        {mat.storageTempZone || '冷藏 0-4℃'}
                      </span>
                    </div>

                    <div 
                      onClick={() => handleOpenEdit(mat, 'shelfLife')}
                      className="flex items-center justify-between text-[10.5px] hover:bg-page-bg px-1.5 py-0.5 rounded-console cursor-pointer transition-colors group"
                      title="点击修改保质期与入库批号并高亮定位"
                    >
                      <span className="text-text-secondary group-hover:text-text-prominent flex items-center gap-1">
                        <span>保质期 / 批号:</span>
                        <Edit3 className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 text-text-secondary transition-opacity" />
                      </span>
                      <span className="tabular-nums text-text-prominent group-hover:text-text-prominent group-hover:underline">
                        {mat.shelfLifeDays ? `${mat.shelfLifeDays}天` : '7天'} · {mat.batchNo || 'LOT-最新'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Footer Action Buttons — 母版 Deck 按钮规格（28px 触控 + 语义色） */}
                <div className="bg-page-bg px-space-md py-1.5 border-t border-border-main flex items-center justify-between gap-1.5 flex-wrap">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleOpenProcessingForMaterial(mat)}
                      className="h-7 px-2 rounded-console bg-card-bg border border-border-main text-text-prominent hover:bg-accent-orange-bg hover:border-accent-orange-bg font-label-micro font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors active:scale-95"
                      title="原料穿串加工转化、记录制成串数、存放位置与在售状态"
                    >
                      <Flame className="w-3 h-3 text-accent-orange" />
                      <span>穿串在售</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenCalculatorForMaterial(mat)}
                      className="h-7 px-2 rounded-console bg-card-bg border border-border-main text-text-prominent hover:bg-status-olive-bg hover:border-status-olive-border font-label-micro font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors active:scale-95"
                      title="自定义公斤除以数量出串测算器"
                    >
                      <Scale className="w-3 h-3 text-status-olive" />
                      <span>出串测算</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(mat)}
                      className="w-7 h-7 rounded-console bg-card-bg border border-border-main text-text-secondary hover:bg-slate-blue-bg hover:border-slate-blue-border cursor-pointer flex items-center justify-center transition-colors"
                      title="修改参数"
                    >
                      <Sliders className="w-3.5 h-3.5 text-slate-blue" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenRestock(mat)}
                      className="h-7 px-2.5 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors shadow-console-1"
                    >
                      <ShoppingCart className="w-3 h-3 text-accent-orange" />
                      <span>快捷补货</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* Mode B: Full 10-Column Purchase Flow Table with Mobile Cards */
        <div className="console-view-fade-in">
          {/* Mobile Card Layout (< md) */}
          <div className="md:hidden divide-y divide-border-main">
            {purchaseRecords.map((rec) => (
              <div
                key={rec.id}
                onClick={() => handleOpenTraceRecord(rec)}
                className="p-space-md space-y-2 hover:bg-page-bg transition-colors cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="tabular-nums font-label-micro text-text-secondary bg-page-bg border border-border-main px-1.5 py-0.2 rounded-[2px]">
                        {rec.purchaseNo}
                      </span>
                      <span className="px-1.5 py-0.2 rounded-[2px] bg-dark-container text-white font-label-micro font-bold uppercase tracking-wider">
                        {rec.category}
                      </span>
                      <span className="px-1.5 py-0.2 rounded-[2px] bg-slate-blue-bg text-slate-blue border border-slate-blue-border font-label-micro font-bold uppercase tracking-wider">
                        {rec.platformName || '美菜网'} ({rec.procurementMethod || '平台采购'})
                      </span>
                    </div>
                    <h4 className="font-label-md font-bold text-text-prominent mt-1 flex items-center gap-1.5">
                      <span>{rec.itemName}</span>
                      {rec.brand && <span className="font-label-micro font-normal text-text-muted">[{rec.brand}]</span>}
                    </h4>
                  </div>
                  <div>
                    {rec.status === 'completed' && (
                      <span className="px-2 py-0.5 bg-status-olive-bg text-status-olive border border-status-olive-border rounded-console font-label-micro font-bold uppercase tracking-wider">
                        已入库
                      </span>
                    )}
                    {rec.status === 'in_transit' && (
                      <span className="px-2 py-0.5 bg-slate-blue-bg text-slate-blue border border-slate-blue-border rounded-console font-label-micro font-bold uppercase tracking-wider flex items-center gap-1">
                        <Truck className="w-2.5 h-2.5" />
                        <span>在途冷链</span>
                      </span>
                    )}
                    {rec.status === 'pending_approval' && (
                      <span className="px-2 py-0.5 bg-accent-orange-bg text-accent-orange border border-accent-orange-bg rounded-console font-label-micro font-bold uppercase tracking-wider">
                        待审核
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 bg-page-bg p-space-sm rounded-console border border-border-main font-label-micro">
                  <div>
                    <span className="text-text-secondary font-normal">采购数量: </span>
                    <strong className="tabular-nums text-text-prominent font-semibold">{rec.quantity} {rec.unit}</strong>
                    <span className="text-text-secondary text-[10px] block font-normal">
                      单价: ¥{rec.unitPrice.toFixed(2)} {rec.pricePerKg ? `(¥${rec.pricePerKg}/kg)` : ''}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-text-secondary font-normal">订单总额: </span>
                    <div className="tabular-nums font-semibold text-xs text-text-prominent">
                      ¥{rec.totalAmount.toFixed(2)}
                    </div>
                    {rec.specGramsPerPack && (
                      <span className="font-label-micro text-text-muted block font-normal">
                        {rec.specGramsPerPack}g×{rec.specPacksPerBox || 20}包×{rec.specBoxes || 1}件
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-0.5 font-label-micro text-text-muted">
                  <div className="truncate max-w-[170px]">送至: {rec.destinationLocation || '车载冷柜'}</div>
                  <div className="text-[#1a4d88] font-normal flex items-center gap-0.5">
                    <ShieldCheck className="w-3 h-3 text-[#2b593f]" />
                    <span>查看资质溯源档案 &gt;</span>
                  </div>
                </div>
              </div>
            ))}

            {/* Mobile Footer Total */}
            <div className="p-3 bg-page-bg border-t border-border-main flex items-center justify-between text-xs font-normal text-text-prominent">
              <span>全量共 {purchaseRecords.length} 笔订单</span>
              <div className="text-right">
                <span className="font-label-sm text-text-secondary font-normal mr-1.5">总采购支出:</span>
                <span className="tabular-nums text-sm font-semibold text-text-prominent">¥{totalSpend.toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-page-bg border-b border-border-main font-label-micro text-text-muted uppercase tracking-wider sticky top-0 z-20">
                  <th className="p-space-md min-w-[120px]">采购单号</th>
                  <th className="p-space-md min-w-[120px]">平台与采购方式</th>
                  <th className="p-space-md min-w-[170px]">原料品名 / 品牌</th>
                  <th className="p-space-md min-w-[170px]">规格换算 (克×包×件)</th>
                  <th className="p-space-md text-right min-w-[110px]">数量与单价</th>
                  <th className="p-space-md text-right min-w-[110px]">折合公斤价</th>
                  <th className="p-space-md text-right min-w-[110px]">订单总额</th>
                  <th className="p-space-md min-w-[150px]">履约配送时间 / 地点</th>
                  <th className="p-space-md text-center min-w-[100px]">状态</th>
                  <th className="p-space-md text-center min-w-[110px]">全量资质溯源</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-main font-body-md text-text-prominent">
                {purchaseRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-page-bg transition-colors">
                    <td className="p-space-md tabular-nums text-text-prominent">
                      <div className="font-medium">{rec.purchaseNo}</div>
                      <div className="font-label-micro uppercase tracking-wider text-text-muted">{rec.timestamp}</div>
                    </td>
                    <td className="p-space-md">
                      <div className="font-normal text-text-prominent">{rec.platformName || '美菜网供应链'}</div>
                      <div className="font-label-micro text-slate-blue bg-slate-blue-bg border border-slate-blue-border px-1 py-0.2 rounded-[2px] inline-block mt-0.5 font-bold uppercase tracking-wider">
                        {rec.procurementMethod || '平台直采'}
                      </div>
                    </td>
                    <td className="p-space-md font-medium text-text-prominent">
                      <div>{rec.itemName}</div>
                      <div className="font-label-micro text-text-muted font-normal flex items-center gap-1">
                        <span>品牌: {rec.brand || '自选优选'}</span>
                        <span>·</span>
                        <span>{rec.category}</span>
                      </div>
                    </td>
                    <td className="p-space-md text-text-prominent tabular-nums font-label-micro">
                      <div>{rec.specGramsPerPack || 500}g × {rec.specPacksPerBox || 20}包 × {rec.specBoxes || 1}件</div>
                      <div className="font-label-micro text-status-olive font-normal">
                        标准号: {rec.standardCode || 'GB/T 20575'}
                      </div>
                    </td>
                    <td className="p-space-md text-right tabular-nums text-text-prominent">
                      <div className="font-medium">{rec.quantity} {rec.unit}</div>
                      <div className="font-label-micro uppercase tracking-wider text-text-muted">¥{rec.unitPrice.toFixed(2)}/{rec.unit}</div>
                    </td>
                    <td className="p-space-md text-right tabular-nums text-status-olive font-medium">
                      ¥{(rec.pricePerKg || rec.unitPrice).toFixed(2)}/kg
                    </td>
                    <td className="p-space-md text-right tabular-nums font-semibold text-text-prominent">
                      ¥{rec.totalAmount.toFixed(2)}
                    </td>
                    <td className="p-space-md text-text-prominent font-label-micro">
                      <div className="truncate max-w-[130px]" title={rec.destinationLocation || '餐车指定冷库'}>
                        📍 {rec.destinationLocation || '餐车指定冷柜'}
                      </div>
                      <div className="font-label-micro text-text-muted">
                        {rec.deliveryTime ? `送达: ${rec.deliveryTime}` : `下单: ${rec.orderTime || rec.timestamp}`}
                      </div>
                    </td>
                    <td className="p-space-md text-center">
                      {rec.status === 'completed' && (
                        <span className="px-1.5 py-0.5 bg-status-olive-bg text-status-olive border border-status-olive-border rounded-console font-label-micro font-bold uppercase tracking-wider">
                          已入库
                        </span>
                      )}
                      {rec.status === 'in_transit' && (
                        <span className="px-1.5 py-0.5 bg-slate-blue-bg text-slate-blue border border-slate-blue-border rounded-console font-label-micro font-bold uppercase tracking-wider flex items-center justify-center gap-1">
                          <Truck className="w-2.5 h-2.5" />
                          <span>在途冷链</span>
                        </span>
                      )}
                      {rec.status === 'pending_approval' && (
                        <span className="px-1.5 py-0.5 bg-accent-orange-bg text-accent-orange border border-accent-orange-bg rounded-console font-label-micro font-bold uppercase tracking-wider">
                          待审核
                        </span>
                      )}
                    </td>
                    <td className="p-space-md text-center">
                      <button
                        type="button"
                        onClick={() => handleOpenTraceRecord(rec)}
                        className="px-2 h-6 rounded-console bg-card-bg border border-border-main hover:bg-status-olive-bg hover:border-status-olive-border text-text-prominent font-label-micro font-bold uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer transition-colors mx-auto"
                        title="查看产品标准号、生产日期、资质证明与完整履约信息"
                      >
                        <ShieldCheck className="w-3 h-3 text-status-olive" />
                        <span>溯源档案</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-page-bg font-normal text-text-prominent border-t border-border-main">
                <tr>
                  <td colSpan={4} className="p-space-md text-text-secondary">
                    全量合计：{purchaseRecords.length} 笔订单
                  </td>
                  <td colSpan={2} className="p-space-md text-right text-text-secondary">总采购支出金额：</td>
                  <td className="p-space-md text-right tabular-nums font-semibold text-text-prominent">
                    ¥{totalSpend.toFixed(2)}
                  </td>
                  <td colSpan={3}></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
      </div>

      {/* MODAL 1: Edit Material & Safety Stock Parameters (编辑原料档案与安全库存) */}
      {isEditModalOpen && editingMaterial && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-card-bg w-full max-w-xl rounded-console border border-border-main shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-fast text-xs my-6">
            <div className="bg-page-bg px-4 py-3 border-b border-border-main flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-console bg-dark-container text-white flex items-center justify-center font-bold">
                  <Edit2 className="w-3.5 h-3.5 text-[#7f9fc4]" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-text-prominent">编辑原料档案与安全库存参数</h3>
                  <p className="text-[11px] text-[#71767B]">修改当前在库量、警戒阈值、参考价格及合作商信息</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="text-[#71767B] hover:text-text-prominent cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Field Jump Navigation Bar (快速跳转聚焦栏) */}
            <div className="bg-page-bg/90 border-b border-[#E2E2DF] px-3.5 py-1.5 flex items-center gap-1.5 overflow-x-auto text-[11px]">
              <span className="text-text-prominent font-bold shrink-0 flex items-center gap-1 mr-1 text-[11px]">
                <Sparkles className="w-3.5 h-3.5 text-[#1a4d88]" />
                <span>字段快速跳转:</span>
              </span>
              {[
                { key: 'brand', label: '① 品牌名称' },
                { key: 'specPackaging', label: '② 包装换算' },
                { key: 'pricePerKg', label: '③ 折合公斤价' },
                { key: 'platformName', label: '④ 渠道标准' },
                { key: 'name', label: '⑤ 基础品名' },
                { key: 'currentStock', label: '⑥ 在库预警' },
                { key: 'purchasePrice', label: '⑦ 采购单价' },
                { key: 'supplier', label: '⑧ 合作供应商' },
                { key: 'supplierContact', label: '⑨ 对接联系人' },
                { key: 'storageTempZone', label: '⑩ 存储温区' },
                { key: 'shelfLife', label: '⑪ 保质期/批号' },
                { key: 'storageLocation', label: '⑫ 存放库位' }
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => handleJumpToEditField(f.key)}
                  className={`px-2 py-0.5 rounded-console cursor-pointer whitespace-nowrap text-[10.5px] transition flex items-center gap-1 ${
                    editHighlightField === f.key
                      ? 'bg-[#1a4d88] text-white font-bold shadow-xs'
                      : 'bg-card-bg text-text-prominent hover:bg-[#eef3fa] border border-border-main'
                  }`}
                >
                  <span>{f.label}</span>
                  {editHighlightField === f.key && <span className="w-1.5 h-1.5 rounded-full bg-card-bg animate-pulse" />}
                </button>
              ))}
            </div>

            <div className="p-4 space-y-3.5 max-h-[75vh] overflow-y-auto">
              {/* 1. Basic Info */}
              <div 
                ref={editFieldRefs.name}
                className={`space-y-2 p-2.5 rounded-console border transition ${
                  editHighlightField === 'name' ? 'ring-2 ring-[#1c5598] border-[#1c5598] bg-[#eef3fa]/70 shadow-xs' : 'border-transparent'
                }`}
              >
                <h4 className="font-bold text-text-prominent text-xs flex items-center justify-between pb-1 border-b border-[#F6F6F4]">
                  <span className="flex items-center gap-1.5">
                    <Boxes className="w-3.5 h-3.5 text-[#1a4d88]" />
                    <span>1. 基础物料信息</span>
                  </span>
                  {editHighlightField === 'name' && (
                    <span className="text-[10px] bg-[#1a4d88] text-white font-bold px-1.5 py-0.2 rounded-xs shadow-xs animate-bounce">
                      🎯 当前修改项
                    </span>
                  )}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-[#71767B] font-medium mb-1">原料品名 *</label>
                    <input
                      type="text"
                      value={editingMaterial.name}
                      onChange={(e) => setEditingMaterial({ ...editingMaterial, name: e.target.value })}
                      className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent font-bold focus:outline-none focus:border-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#71767B] font-medium mb-1">SKU 编码</label>
                    <input
                      type="text"
                      value={editingMaterial.sku}
                      onChange={(e) => setEditingMaterial({ ...editingMaterial, sku: e.target.value })}
                      className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs tabular-nums text-text-prominent focus:outline-none focus:border-[#111827]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-[#71767B] font-medium mb-1">所属品类</label>
                    <select
                      value={editingMaterial.category}
                      onChange={(e) => setEditingMaterial({ ...editingMaterial, category: e.target.value as any })}
                      className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                    >
                      {categories.filter((c) => c !== '全部').map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#71767B] font-medium mb-1">计量单位</label>
                    <input
                      type="text"
                      value={editingMaterial.unit}
                      onChange={(e) => setEditingMaterial({ ...editingMaterial, unit: e.target.value })}
                      placeholder="kg, 份, 箱, 瓶..."
                      className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#71767B] font-medium mb-1">规格包装描述</label>
                    <input
                      type="text"
                      value={editingMaterial.spec || ''}
                      onChange={(e) => setEditingMaterial({ ...editingMaterial, spec: e.target.value })}
                      placeholder="如 1kg/袋, 25kg/箱"
                      className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Brand, Spec & Procurement Package Conversion (品牌规格与包件换算) */}
              <div className="space-y-3 p-3 rounded-console border border-[#c9d8ec] bg-[#eef3fa]/30">
                <h4 className="font-bold text-text-prominent text-xs flex items-center justify-between pb-1 border-b border-[#c9d8ec]/80">
                  <span className="flex items-center gap-1.5">
                    <ShoppingBag className="w-3.5 h-3.5 text-[#1a4d88]" />
                    <span>2. 品牌规格与包件换算 (采购入库标准)</span>
                  </span>
                  {(editHighlightField === 'brand' || editHighlightField === 'specPackaging' || editHighlightField === 'pricePerKg' || editHighlightField === 'platformName') && (
                    <span className="text-[10px] bg-[#1a4d88] text-white font-bold px-1.5 py-0.2 rounded-xs shadow-xs animate-bounce">
                      🎯 当前修改项
                    </span>
                  )}
                </h4>

                {/* 品牌字段 */}
                <div 
                  ref={editFieldRefs.brand}
                  className={`p-2 rounded-console transition ${
                    editHighlightField === 'brand' ? 'ring-2 ring-[#1c5598] bg-[#dbe6f5]/70 border border-[#7f9fc4]' : 'bg-card-bg/80 border border-border-main'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-bold text-[#111827]">
                      品牌名称 (Brand) *
                    </label>
                    {editHighlightField === 'brand' && (
                      <span className="text-[10px] text-[#174578] font-bold">正在修改品牌</span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={editingMaterial.brand || ''}
                    onChange={(e) => setEditingMaterial({ ...editingMaterial, brand: e.target.value })}
                    placeholder="如：恒阳、双汇、正大、蜀海、安井..."
                    className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent font-bold focus:outline-none focus:border-[#1a4d88]"
                  />
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {['恒阳牛羊', '双汇冷鲜', '正大食品', '蜀海供应链', '安井食品', '大红门', '雨润冷鲜', '自选优选'].map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setEditingMaterial({ ...editingMaterial, brand: b })}
                        className={`px-1.5 py-0.5 text-[9.5px] border rounded-console cursor-pointer transition-colors ${
                          editingMaterial.brand === b
                            ? 'bg-[#1a4d88] text-white border-[#1a4d88] font-bold'
                            : 'bg-card-bg text-[#5A5854] border-[#E2E2DF] hover:bg-[#F6F6F4]'
                        }`}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 包件规格换算 */}
                <div 
                  ref={editFieldRefs.specPackaging}
                  className={`p-2 rounded-console transition ${
                    editHighlightField === 'specPackaging' ? 'ring-2 ring-[#1c5598] bg-[#dbe6f5]/70 border border-[#7f9fc4]' : 'bg-card-bg/80 border border-border-main'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-bold text-[#111827]">
                      包装规格换算参数 (单包克重 × 箱包数 × 件数)
                    </label>
                    {editHighlightField === 'specPackaging' && (
                      <span className="text-[10px] text-[#174578] font-bold">正在修改包装换算</span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <span className="text-[10px] text-[#71767B] block mb-0.5">单包克重 (g)</span>
                      <input
                        type="number"
                        step="10"
                        value={editingMaterial.specGramsPerPack || 500}
                        onChange={(e) => {
                          const grams = Number(e.target.value) || 0;
                          const packs = editingMaterial.specPacksPerBox || 20;
                          const boxes = editingMaterial.specBoxes || 1;
                          const calculatedKg = parseFloat(((grams * packs * boxes) / 1000).toFixed(2));
                          setEditingMaterial({
                            ...editingMaterial,
                            specGramsPerPack: grams,
                            specCalculatedKg: calculatedKg
                          });
                        }}
                        className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2 py-1 tabular-nums text-xs font-bold text-text-prominent"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-[#71767B] block mb-0.5">每箱包数 (包)</span>
                      <input
                        type="number"
                        step="1"
                        value={editingMaterial.specPacksPerBox || 20}
                        onChange={(e) => {
                          const packs = Number(e.target.value) || 0;
                          const grams = editingMaterial.specGramsPerPack || 500;
                          const boxes = editingMaterial.specBoxes || 1;
                          const calculatedKg = parseFloat(((grams * packs * boxes) / 1000).toFixed(2));
                          setEditingMaterial({
                            ...editingMaterial,
                            specPacksPerBox: packs,
                            specCalculatedKg: calculatedKg
                          });
                        }}
                        className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2 py-1 tabular-nums text-xs font-bold text-text-prominent"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-[#71767B] block mb-0.5">采购件数 (件/箱)</span>
                      <input
                        type="number"
                        step="1"
                        value={editingMaterial.specBoxes || 1}
                        onChange={(e) => {
                          const boxes = Number(e.target.value) || 0;
                          const grams = editingMaterial.specGramsPerPack || 500;
                          const packs = editingMaterial.specPacksPerBox || 20;
                          const calculatedKg = parseFloat(((grams * packs * boxes) / 1000).toFixed(2));
                          setEditingMaterial({
                            ...editingMaterial,
                            specBoxes: boxes,
                            specCalculatedKg: calculatedKg
                          });
                        }}
                        className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2 py-1 tabular-nums text-xs font-bold text-text-prominent"
                      />
                    </div>
                  </div>
                  <div className="text-[10.5px] text-[#244c35] bg-[#edf3ec] px-2 py-1 mt-1.5 rounded-console border border-[#c4dcbc] flex items-center justify-between tabular-nums font-medium">
                    <span>
                      换算总重: {editingMaterial.specGramsPerPack || 500}g × {editingMaterial.specPacksPerBox || 20}包 × {editingMaterial.specBoxes || 1}件
                    </span>
                    <strong className="text-[#1f4230]">
                      ≈ {editingMaterial.specCalculatedKg || (((editingMaterial.specGramsPerPack || 500) * (editingMaterial.specPacksPerBox || 20) * (editingMaterial.specBoxes || 1)) / 1000).toFixed(2)} kg
                    </strong>
                  </div>
                </div>

                {/* 折合公斤单价 & 采购平台标准号 */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div 
                    ref={editFieldRefs.pricePerKg}
                    className={`p-2 rounded-console transition ${
                      editHighlightField === 'pricePerKg' ? 'ring-2 ring-[#1c5598] bg-[#dbe6f5]/70 border border-[#7f9fc4]' : 'bg-card-bg/80 border border-border-main'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-bold text-[#111827]">
                        折合公斤单价 (元/kg) *
                      </label>
                      {editHighlightField === 'pricePerKg' && (
                        <span className="text-[10px] text-[#174578] font-bold">正在修改公斤单价</span>
                      )}
                    </div>
                    <div className="relative">
                      <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-[#71767B]">¥</span>
                      <input
                        type="number"
                        step="0.1"
                        value={editingMaterial.pricePerKg || editingMaterial.purchasePrice}
                        onChange={(e) => setEditingMaterial({ ...editingMaterial, pricePerKg: Number(e.target.value) })}
                        className="w-full bg-card-bg border border-[#E2E2DF] rounded-console pl-5 pr-2 py-1 tabular-nums font-bold text-xs text-[#244c35] focus:outline-none focus:border-[#1a4d88]"
                      />
                    </div>
                    <span className="text-[10px] text-[#71767B] block mt-0.5">用于精确计算单串用料成本</span>
                  </div>

                  <div 
                    ref={editFieldRefs.platformName}
                    className={`p-2 rounded-console transition ${
                      editHighlightField === 'platformName' ? 'ring-2 ring-[#1c5598] bg-[#dbe6f5]/70 border border-[#7f9fc4]' : 'bg-card-bg/80 border border-border-main'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-bold text-[#111827]">
                        采购平台渠道 / 标准号
                      </label>
                      {editHighlightField === 'platformName' && (
                        <span className="text-[10px] text-[#174578] font-bold">正在修改渠道标准</span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        value={editingMaterial.platformName || '美菜网'}
                        onChange={(e) => setEditingMaterial({ ...editingMaterial, platformName: e.target.value })}
                        placeholder="采购平台/渠道"
                        className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2 py-1 text-xs text-text-prominent focus:outline-none focus:border-[#1a4d88]"
                      />
                      <input
                        type="text"
                        value={editingMaterial.standardCode || 'GB/T 20575'}
                        onChange={(e) => setEditingMaterial({ ...editingMaterial, standardCode: e.target.value })}
                        placeholder="执行标准号"
                        className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2 py-1 tabular-nums text-xs text-text-prominent focus:outline-none focus:border-[#1a4d88]"
                      />
                    </div>
                    <span className="text-[10px] text-[#71767B] block mt-0.5">溯源存证标准号</span>
                  </div>
                </div>
              </div>

              {/* 3. Stock & Threshold Parameters */}
              <div 
                ref={editFieldRefs.currentStock}
                className={`space-y-2 pt-1 p-2.5 rounded-console border transition ${
                  editHighlightField === 'currentStock' ? 'ring-2 ring-[#1c5598] border-[#1c5598] bg-[#eef3fa]/70 shadow-xs' : 'border-transparent'
                }`}
              >
                <h4 className="font-bold text-text-prominent text-xs flex items-center justify-between pb-1 border-b border-[#F6F6F4]">
                  <span className="flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#a85b00]" />
                    <span>3. 库存与安全预警参数</span>
                  </span>
                  {editHighlightField === 'currentStock' && (
                    <span className="text-[10px] bg-[#1a4d88] text-white font-bold px-1.5 py-0.2 rounded-xs shadow-xs animate-bounce">
                      🎯 当前修改项
                    </span>
                  )}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-page-bg p-3 rounded-console border border-border-main">
                  <div>
                    <label className="block text-[11px] text-text-prominent font-bold mb-1">
                      当前在库存量 ({editingMaterial.unit}) *
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={editingMaterial.currentStock}
                      onChange={(e) =>
                        setEditingMaterial({ ...editingMaterial, currentStock: Number(e.target.value) })
                      }
                      className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 tabular-nums font-bold text-sm text-text-prominent focus:outline-none focus:border-[#111827]"
                    />
                    <span className="text-[10px] text-[#71767B]">实时系统记账存量</span>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#a01616] font-bold mb-1">
                      安全库存警戒线 ({editingMaterial.unit}) *
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={editingMaterial.safetyStock}
                      onChange={(e) =>
                        setEditingMaterial({ ...editingMaterial, safetyStock: Number(e.target.value) })
                      }
                      className="w-full bg-card-bg border border-[#e5aba6] rounded-console px-2.5 py-1.5 tabular-nums font-bold text-sm text-[#a01616] focus:outline-none focus:border-[#a01616]"
                    />
                    <span className="text-[10px] text-[#ba1a1a]">低于此值触发红色报警</span>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#71767B] font-medium mb-1">
                      建议补货量 ({editingMaterial.unit})
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={editingMaterial.reorderSuggestion}
                      onChange={(e) =>
                        setEditingMaterial({ ...editingMaterial, reorderSuggestion: Number(e.target.value) })
                      }
                      className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 tabular-nums text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                    />
                    <span className="text-[10px] text-[#71767B]">一键补货默认填充</span>
                  </div>
                </div>
              </div>

              {/* 4. Price & Supplier Partner Details */}
              <div className="space-y-2.5 pt-1 p-2.5 rounded-console border border-border-main bg-page-bg/50">
                <h4 className="font-bold text-text-prominent text-xs flex items-center justify-between pb-1 border-b border-border-main">
                  <span className="flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#3f4a5b]" />
                    <span>4. 参考价格与合作供应商档案 (采购对接标准)</span>
                  </span>
                  {(editHighlightField === 'purchasePrice' || editHighlightField === 'supplier' || editHighlightField === 'supplierContact') && (
                    <span className="text-[10px] bg-[#3f4a5b] text-white font-bold px-1.5 py-0.2 rounded-xs shadow-xs animate-bounce">
                      🎯 当前修改项
                    </span>
                  )}
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* 参考采购价格 */}
                  <div 
                    ref={editFieldRefs.purchasePrice}
                    className={`p-2.5 rounded-console border transition ${
                      editHighlightField === 'purchasePrice' ? 'ring-2 ring-[#1c5598] border-[#1c5598] bg-[#dbe6f5]/70 shadow-xs' : 'border-border-main bg-card-bg'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] text-text-prominent font-bold">
                        参考采购价格 (元/{editingMaterial.unit}) *
                      </label>
                      {editHighlightField === 'purchasePrice' && (
                        <span className="text-[10px] text-[#174578] font-bold">正在修改采购参考价</span>
                      )}
                    </div>
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-[#71767B]">¥</span>
                      <input
                        type="number"
                        step="0.1"
                        value={editingMaterial.purchasePrice}
                        onChange={(e) =>
                          setEditingMaterial({ ...editingMaterial, purchasePrice: Number(e.target.value) })
                        }
                        className="w-full bg-card-bg border border-[#E2E2DF] rounded-console pl-6 pr-2.5 py-1.5 tabular-nums font-bold text-xs text-text-prominent focus:outline-none focus:border-[#1a4d88]"
                      />
                    </div>
                    <span className="text-[10px] text-[#71767B] block mt-1">进货入库时默认以此价格计入流水</span>
                  </div>

                  {/* 合作供应商名称 */}
                  <div 
                    ref={editFieldRefs.supplier}
                    className={`p-2.5 rounded-console border transition ${
                      editHighlightField === 'supplier' ? 'ring-2 ring-[#4a5568] border-[#4a5568] bg-[#dbe6f5]/70 shadow-xs' : 'border-border-main bg-card-bg'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] text-text-prominent font-bold flex items-center gap-1">
                        <Building2 className="w-3 h-3 text-[#3f4a5b]" />
                        <span>合作供应商名称 (Supplier) *</span>
                      </label>
                      {editHighlightField === 'supplier' && (
                        <span className="text-[10px] text-[#35404e] font-bold">正在修改合作供应商</span>
                      )}
                    </div>
                    <input
                      type="text"
                      value={editingMaterial.supplier}
                      onChange={(e) => setEditingMaterial({ ...editingMaterial, supplier: e.target.value })}
                      placeholder="如 中粮安达直供冷链、蜀海供应链..."
                      className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent font-bold focus:outline-none focus:border-[#3f4a5b]"
                    />
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {['中粮安达直供冷链', '蜀海北京总仓', '恒阳冷链配送中心', '华东牛羊批发基地', '大红门屠宰直供', '自选优选直供'].map((sup) => (
                        <button
                          key={sup}
                          type="button"
                          onClick={() => setEditingMaterial({ ...editingMaterial, supplier: sup })}
                          className={`px-1.5 py-0.5 text-[9.5px] border rounded-console cursor-pointer transition-colors ${
                            editingMaterial.supplier === sup
                              ? 'bg-[#3f4a5b] text-white border-[#3f4a5b] font-bold'
                              : 'bg-card-bg text-text-secondary border-border-main hover:bg-page-bg'
                          }`}
                        >
                          {sup}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 对接联系人与通讯 */}
                <div 
                  ref={editFieldRefs.supplierContact}
                  className={`p-2.5 rounded-console border transition ${
                    editHighlightField === 'supplierContact' ? 'ring-2 ring-[#1c5598] border-[#1c5598] bg-[#dbe6f5]/70 shadow-xs' : 'border-border-main bg-card-bg'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-[11px] text-text-prominent font-bold flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-[#1a4d88]" />
                      <span>对接联系人与联络通讯</span>
                    </label>
                    {editHighlightField === 'supplierContact' && (
                      <span className="text-[10px] text-[#174578] font-bold">正在修改对接联系人</span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[10.5px] text-[#71767B] font-medium mb-1">对接联系人姓名</label>
                      <input
                        type="text"
                        value={editingMaterial.supplierContact || ''}
                        onChange={(e) =>
                          setEditingMaterial({ ...editingMaterial, supplierContact: e.target.value })
                        }
                        placeholder="如 张经理 / 李厂长"
                        className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent font-medium focus:outline-none focus:border-[#1a4d88]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] text-[#71767B] font-medium mb-1">联系电话 / 微信</label>
                      <input
                        type="text"
                        value={editingMaterial.supplierPhone || ''}
                        onChange={(e) =>
                          setEditingMaterial({ ...editingMaterial, supplierPhone: e.target.value })
                        }
                        placeholder="如 138-0000-0000"
                        className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent tabular-nums focus:outline-none focus:border-[#1a4d88]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] text-[#71767B] font-medium mb-1">供货周期 (天)</label>
                      <input
                        type="number"
                        value={editingMaterial.supplierLeadDays || 1}
                        onChange={(e) =>
                          setEditingMaterial({ ...editingMaterial, supplierLeadDays: Number(e.target.value) })
                        }
                        className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent tabular-nums focus:outline-none focus:border-[#1a4d88]"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 5. Storage & Temperature */}
              <div className="space-y-2.5 pt-1 p-2.5 rounded-console border border-border-main bg-page-bg/50">
                <h4 className="font-bold text-text-prominent text-xs flex items-center justify-between pb-1 border-b border-border-main">
                  <span className="flex items-center gap-1.5">
                    <Thermometer className="w-3.5 h-3.5 text-[#1a4d88]" />
                    <span>5. 存放库位、温区控制与保质期档案</span>
                  </span>
                  {(editHighlightField === 'storageTempZone' || editHighlightField === 'shelfLife' || editHighlightField === 'storageLocation') && (
                    <span className="text-[10px] bg-[#1a4d88] text-white font-bold px-1.5 py-0.2 rounded-xs shadow-xs animate-bounce">
                      🎯 当前修改项
                    </span>
                  )}
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* 存储温区 */}
                  <div 
                    ref={editFieldRefs.storageTempZone}
                    className={`p-2.5 rounded-console border transition ${
                      editHighlightField === 'storageTempZone' ? 'ring-2 ring-[#1c5598] border-[#1c5598] bg-[#dbe6f5]/70 shadow-xs' : 'border-border-main bg-card-bg'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] text-text-prominent font-bold flex items-center gap-1">
                        <Thermometer className="w-3 h-3 text-[#1a4d88]" />
                        <span>存储温区 (Temperature Zone) *</span>
                      </label>
                      {editHighlightField === 'storageTempZone' && (
                        <span className="text-[10px] text-[#174578] font-bold">正在修改存储温区</span>
                      )}
                    </div>
                    <select
                      value={editingMaterial.storageTempZone || '冷藏 0-4℃'}
                      onChange={(e) =>
                        setEditingMaterial({ ...editingMaterial, storageTempZone: e.target.value })
                      }
                      className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent font-bold focus:outline-none focus:border-[#1a4d88]"
                    >
                      <option value="冷冻 -18℃">冷冻 -18℃</option>
                      <option value="冷藏 0-4℃">冷藏 0-4℃</option>
                      <option value="微冻 -2~0℃">微冻 -2~0℃</option>
                      <option value="恒温 12-15℃">恒温 12-15℃</option>
                      <option value="常温阴凉通风">常温阴凉通风</option>
                    </select>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {['冷冻 -18℃', '冷藏 0-4℃', '微冻 -2~0℃', '恒温 12-15℃', '常温阴凉通风'].map((temp) => (
                        <button
                          key={temp}
                          type="button"
                          onClick={() => setEditingMaterial({ ...editingMaterial, storageTempZone: temp })}
                          className={`px-1.5 py-0.5 text-[9.5px] border rounded-console cursor-pointer transition-colors ${
                            editingMaterial.storageTempZone === temp
                              ? 'bg-[#1a4d88] text-white border-[#1a4d88] font-bold'
                              : 'bg-card-bg text-text-secondary border-border-main hover:bg-page-bg'
                          }`}
                        >
                          {temp}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 保质期与批号 */}
                  <div 
                    ref={editFieldRefs.shelfLife}
                    className={`p-2.5 rounded-console border transition ${
                      editHighlightField === 'shelfLife' ? 'ring-2 ring-[#4d7a45] border-[#4d7a45] bg-[#dfe9dc]/70 shadow-xs' : 'border-border-main bg-card-bg'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] text-text-prominent font-bold flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#2b593f]" />
                        <span>保质期天数与批号 *</span>
                      </label>
                      {editHighlightField === 'shelfLife' && (
                        <span className="text-[10px] text-[#244c35] font-bold">正在修改保质期与批号</span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-[10px] text-[#71767B] block mb-0.5">保质期 (天)</span>
                        <input
                          type="number"
                          value={editingMaterial.shelfLifeDays || 7}
                          onChange={(e) =>
                            setEditingMaterial({ ...editingMaterial, shelfLifeDays: Number(e.target.value) })
                          }
                          className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2 py-1.5 text-xs text-text-prominent tabular-nums font-bold focus:outline-none focus:border-[#2b593f]"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-[#71767B] block mb-0.5">生产批号 (LOT)</span>
                        <input
                          type="text"
                          value={editingMaterial.batchNo || ''}
                          onChange={(e) =>
                            setEditingMaterial({ ...editingMaterial, batchNo: e.target.value })
                          }
                          placeholder="LOT-20260907"
                          className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2 py-1.5 text-xs text-text-prominent tabular-nums focus:outline-none focus:border-[#2b593f]"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 存放库位 */}
                <div 
                  ref={editFieldRefs.storageLocation}
                  className={`p-2.5 rounded-console border transition ${
                    editHighlightField === 'storageLocation' ? 'ring-2 ring-[#1c5598] border-[#1c5598] bg-[#dbe6f5]/70 shadow-xs' : 'border-border-main bg-card-bg'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] text-text-prominent font-bold flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#1a4d88]" />
                      <span>存放库位 (Storage Location)</span>
                    </label>
                    {editHighlightField === 'storageLocation' && (
                      <span className="text-[10px] text-[#174578] font-bold">正在修改存放库位</span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={editingMaterial.storageLocation}
                    onChange={(e) =>
                      setEditingMaterial({ ...editingMaterial, storageLocation: e.target.value })
                    }
                    placeholder="如 餐车急冻抽屉 B-02 / 冷库 A-03"
                    className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#1a4d88]"
                  />
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {['冷库 A-01', '冷库 A-02', '冷库 B-03', '餐车急冻抽屉 B-02', '中央仓保鲜区 C-01'].map((loc) => (
                      <button
                        key={loc}
                        type="button"
                        onClick={() => setEditingMaterial({ ...editingMaterial, storageLocation: loc })}
                        className={`px-1.5 py-0.5 text-[9.5px] border rounded-console cursor-pointer transition-colors ${
                          editingMaterial.storageLocation === loc
                            ? 'bg-[#1a4d88] text-white border-[#1a4d88] font-bold'
                            : 'bg-card-bg text-text-secondary border-border-main hover:bg-page-bg'
                        }`}
                      >
                        {loc}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="bg-page-bg px-4 py-3 border-t border-border-main flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleDeleteMaterial(editingMaterial.id, editingMaterial.name)}
                className="text-[#a01616] hover:text-[#881313] flex items-center gap-1 cursor-pointer text-xs font-medium"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>删除档案</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-3 py-1.5 rounded-console bg-card-bg text-[#71767B] border border-[#E2E2DF] hover:bg-[#F6F6F4] cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleSaveEditMaterial}
                  className="px-4 py-1.5 rounded-console bg-dark-container text-white hover:bg-black font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Save className="w-3.5 h-3.5 text-[#7fae76]" />
                  <span>保存修改并生效</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Create New Raw Material (新建原料档案) */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-card-bg w-full max-w-xl rounded-console border border-border-main shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-fast text-xs my-6">
            <div className="bg-page-bg px-4 py-3 border-b border-border-main flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-console bg-dark-container text-white flex items-center justify-center font-bold">
                  <Plus className="w-3.5 h-3.5 text-[#7fae76]" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-text-prominent">新建原料档案与库存基准</h3>
                  <p className="text-[11px] text-[#71767B]">录入新食材或消耗物料，设定安全库存与直通供应商</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="text-[#71767B] hover:text-text-prominent cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">原料品名 *</label>
                  <input
                    type="text"
                    placeholder="如：内蒙古锡盟羔羊后腿肉"
                    value={createForm.name || ''}
                    onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent font-bold focus:outline-none focus:border-[#111827]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">SKU 编码</label>
                  <input
                    type="text"
                    value={createForm.sku || ''}
                    onChange={(e) => setCreateForm({ ...createForm, sku: e.target.value })}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs tabular-nums text-text-prominent focus:outline-none focus:border-[#111827]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">品类划分</label>
                  <select
                    value={createForm.category}
                    onChange={(e) => setCreateForm({ ...createForm, category: e.target.value as any })}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                  >
                    {categories.filter((c) => c !== '全部').map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">计量单位</label>
                  <input
                    type="text"
                    placeholder="kg, 份, 箱, 串..."
                    value={createForm.unit || 'kg'}
                    onChange={(e) => setCreateForm({ ...createForm, unit: e.target.value })}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">规格包装</label>
                  <input
                    type="text"
                    placeholder="如 1kg/袋, 25kg/箱"
                    value={createForm.spec || ''}
                    onChange={(e) => setCreateForm({ ...createForm, spec: e.target.value })}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                  />
                </div>
              </div>

              {/* Stock & Thresholds */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-page-bg p-3 rounded-console border border-border-main">
                <div>
                  <label className="block text-[11px] text-text-prominent font-bold mb-1">期初库存量 *</label>
                  <input
                    type="number"
                    step="0.1"
                    value={createForm.currentStock}
                    onChange={(e) => setCreateForm({ ...createForm, currentStock: Number(e.target.value) })}
                    className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 tabular-nums font-bold text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#a01616] font-bold mb-1">安全库存警戒线 *</label>
                  <input
                    type="number"
                    step="0.1"
                    value={createForm.safetyStock}
                    onChange={(e) => setCreateForm({ ...createForm, safetyStock: Number(e.target.value) })}
                    className="w-full bg-card-bg border border-[#e5aba6] rounded-console px-2.5 py-1.5 tabular-nums font-bold text-xs text-[#a01616] focus:outline-none focus:border-[#a01616]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">建议补货量</label>
                  <input
                    type="number"
                    step="0.1"
                    value={createForm.reorderSuggestion}
                    onChange={(e) => setCreateForm({ ...createForm, reorderSuggestion: Number(e.target.value) })}
                    className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 tabular-nums text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                  />
                </div>
              </div>

              {/* Price & Supplier */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-text-prominent font-bold mb-1">参考采购价格 (元/单位) *</label>
                  <input
                    type="number"
                    step="0.1"
                    value={createForm.purchasePrice}
                    onChange={(e) => setCreateForm({ ...createForm, purchasePrice: Number(e.target.value) })}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 tabular-nums font-bold text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">合作商名称 *</label>
                  <input
                    type="text"
                    placeholder="如 威海乳山直供海产"
                    value={createForm.supplier || ''}
                    onChange={(e) => setCreateForm({ ...createForm, supplier: e.target.value })}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent font-semibold focus:outline-none focus:border-[#111827]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">存放库位</label>
                  <input
                    type="text"
                    value={createForm.storageLocation || '冷库 A-01'}
                    onChange={(e) => setCreateForm({ ...createForm, storageLocation: e.target.value })}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">温区控制</label>
                  <select
                    value={createForm.storageTempZone || '冷藏 0-4℃'}
                    onChange={(e) => setCreateForm({ ...createForm, storageTempZone: e.target.value })}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                  >
                    <option value="冷冻 -18℃">冷冻 -18℃</option>
                    <option value="冷藏 0-4℃">冷藏 0-4℃</option>
                    <option value="恒温 12-15℃">恒温 12-15℃</option>
                    <option value="常温阴凉通风">常温阴凉通风</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">保质期 (天)</label>
                  <input
                    type="number"
                    value={createForm.shelfLifeDays || 7}
                    onChange={(e) => setCreateForm({ ...createForm, shelfLifeDays: Number(e.target.value) })}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent tabular-nums focus:outline-none focus:border-[#111827]"
                  />
                </div>
              </div>
            </div>

            <div className="bg-page-bg px-4 py-3 border-t border-border-main flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="px-3 py-1.5 rounded-console bg-card-bg text-[#71767B] border border-[#E2E2DF] hover:bg-[#F6F6F4] cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmCreateMaterial}
                className="px-4 py-1.5 rounded-console bg-dark-container text-white hover:bg-black font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Check className="w-3.5 h-3.5 text-[#7fae76]" />
                <span>完成录入并归档</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Quick Stock Adjustment (盘点校准弹窗) */}
      {adjustModalItem && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3">
          <div className="bg-card-bg w-full max-w-md rounded-console border border-border-main shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-fast text-xs">
            <div className="bg-page-bg px-4 py-3 border-b border-border-main flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-console bg-[#1a4d88] text-white flex items-center justify-center font-bold">
                  <Sliders className="w-3.5 h-3.5" />
                </div>
                <h3 className="font-bold text-sm text-text-prominent">实盘校准与快速库存调整</h3>
              </div>
              <button
                type="button"
                onClick={() => setAdjustModalItem(null)}
                className="text-[#71767B] hover:text-text-prominent cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div className="bg-page-bg p-3 rounded-console border border-border-main space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-text-prominent">{adjustModalItem.name}</span>
                  <span className="tabular-nums text-xs text-[#71767B]">{adjustModalItem.sku}</span>
                </div>
                <div className="flex items-center justify-between text-xs text-[#71767B]">
                  <span>系统账面结存:</span>
                  <span className="tabular-nums font-bold text-text-prominent">
                    {adjustModalItem.currentStock} {adjustModalItem.unit}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-text-prominent font-bold mb-1">
                  实盘修正后在库量 ({adjustModalItem.unit}) *
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={adjustTargetStock}
                  onChange={(e) => setAdjustTargetStock(Number(e.target.value))}
                  className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-3 py-2 tabular-nums font-bold text-base text-text-prominent focus:outline-none focus:border-[#111827]"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[#71767B] font-medium mb-1">调整原因与备注</label>
                <select
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                >
                  <option value="日常实盘校对修正">日常实盘校对修正</option>
                  <option value="备料损耗与切配余量">备料损耗与切配余量</option>
                  <option value="早市验货误差盘点">早市验货误差盘点</option>
                  <option value="打烊封账清点实物">打烊封账清点实物</option>
                </select>
              </div>

              {/* Variance display */}
              <div className="p-2.5 rounded-console bg-page-bg border border-border-main flex items-center justify-between text-xs">
                <span className="text-[#71767B]">差额波动：</span>
                <span
                  className={`tabular-nums font-bold ${
                    adjustTargetStock - adjustModalItem.currentStock >= 0 ? 'text-[#2b593f]' : 'text-[#a01616]'
                  }`}
                >
                  {adjustTargetStock - adjustModalItem.currentStock >= 0 ? '+' : ''}
                  {(adjustTargetStock - adjustModalItem.currentStock).toFixed(1)} {adjustModalItem.unit}
                </span>
              </div>
            </div>

            <div className="bg-page-bg px-4 py-2.5 border-t border-border-main flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustModalItem(null)}
                className="px-3 py-1 rounded-console bg-card-bg text-[#71767B] border border-[#E2E2DF] hover:bg-[#F6F6F4] cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmAdjust}
                className="px-3.5 py-1 rounded-console bg-dark-container text-white hover:bg-black font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5 text-[#7fae76]" />
                <span>确认校准并保存</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Quick Restock Modal (采购详情与快捷补货弹窗) */}
      {restockModalItem && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3">
          <div className="bg-card-bg w-full max-w-lg rounded-console border border-border-main shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-fast text-xs">
            <div className="bg-page-bg px-4 py-3 border-b border-border-main flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-console bg-dark-container text-white flex items-center justify-center font-bold">
                  <ShoppingCart className="w-3.5 h-3.5 text-[#7fae76]" />
                </div>
                <h3 className="font-bold text-sm text-text-prominent">原料档案与快捷补货入库</h3>
              </div>
              <button
                type="button"
                onClick={() => setRestockModalItem(null)}
                className="text-[#71767B] hover:text-text-prominent cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5">
              {/* Material Info Card */}
              <div className="bg-page-bg p-3 rounded-console border border-border-main space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-text-prominent">{restockModalItem.name}</span>
                  <span className="tabular-nums text-xs text-[#71767B]">{restockModalItem.sku}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <span className="text-[#71767B]">当前库存:</span>
                    <div className="tabular-nums font-bold text-text-prominent">
                      {restockModalItem.currentStock} {restockModalItem.unit}
                    </div>
                  </div>
                  <div>
                    <span className="text-[#71767B]">安全警戒线:</span>
                    <div className="tabular-nums text-[#a01616] font-bold">
                      {restockModalItem.safetyStock} {restockModalItem.unit}
                    </div>
                  </div>
                  <div>
                    <span className="text-[#71767B]">库位:</span>
                    <div className="text-text-prominent">{restockModalItem.storageLocation}</div>
                  </div>
                </div>
              </div>

              {/* Form fields */}
              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">
                    合作供应商 (带建议直供标)
                  </label>
                  <select
                    value={restockSupplier}
                    onChange={(e) => setRestockSupplier(e.target.value)}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                  >
                    <option value={restockModalItem.supplier}>
                      {restockModalItem.supplier} {restockModalItem.supplierSuggest ? '⭐ [官方推荐直供]' : ''}
                    </option>
                    {allSuppliers.map((sup) => (
                      <option key={sup} value={sup}>{sup}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-[#71767B] font-medium mb-1">
                      进货单价 (元/{restockModalItem.unit})
                    </label>
                    <input
                      type="number"
                      value={restockPrice}
                      onChange={(e) => setRestockPrice(Number(e.target.value))}
                      className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 tabular-nums text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#71767B] font-medium mb-1">
                      补货数量 ({restockModalItem.unit})
                    </label>
                    <input
                      type="number"
                      value={restockQty}
                      onChange={(e) => setRestockQty(Number(e.target.value))}
                      className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 tabular-nums font-bold text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">入库备注</label>
                  <input
                    type="text"
                    placeholder="如：早市清晨冷链验货合格"
                    value={restockNote}
                    onChange={(e) => setRestockNote(e.target.value)}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                  />
                </div>

                {/* Calculation Summary */}
                <div className="bg-[#EDF3EC] p-2.5 rounded-console border border-[#c4dcbc] flex items-center justify-between text-xs">
                  <span className="text-[#166534] font-medium">本次补货总支出：</span>
                  <span className="tabular-nums font-bold text-[#2b593f] text-sm">
                    ¥{(restockQty * restockPrice).toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-page-bg px-4 py-2.5 border-t border-border-main flex items-center justify-between">
              <span className="text-[11px] text-[#71767B]">提交后系统将自动累加理论库存并记录流水</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRestockModalItem(null)}
                  className="px-3 py-1 rounded-console bg-card-bg text-[#71767B] border border-[#E2E2DF] hover:bg-[#F6F6F4] cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRestock}
                  className="px-3.5 py-1 rounded-console bg-dark-container text-white hover:bg-black font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 text-[#7fae76]" />
                  <span>立刻进货入库</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: New Purchase Order Modal */}
      {isNewOrderModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3">
          <div className="bg-card-bg w-full max-w-lg rounded-console border border-border-main shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-fast text-xs">
            <div className="bg-page-bg px-4 py-3 border-b border-border-main flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-console bg-dark-container text-white flex items-center justify-center font-bold">
                  <Plus className="w-3.5 h-3.5 text-[#7fae76]" />
                </div>
                <h3 className="font-bold text-sm text-text-prominent">下发新采购订单 (PO Generation)</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsNewOrderModalOpen(false)}
                className="text-[#71767B] hover:text-text-prominent cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div>
                <label className="block text-[11px] text-[#71767B] font-medium mb-1">采购原料品名</label>
                <select
                  value={newOrderForm.sku}
                  onChange={(e) => {
                    const found = materials.find((m) => m.sku === e.target.value);
                    if (found) {
                      setNewOrderForm({
                        ...newOrderForm,
                        sku: found.sku,
                        itemName: found.name,
                        category: found.category,
                        supplier: found.supplier,
                        unit: found.unit,
                        unitPrice: found.purchasePrice
                      });
                    }
                  }}
                  className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                >
                  {materials.map((m) => (
                    <option key={m.sku} value={m.sku}>
                      {m.name} ({m.sku}) - 存量 {m.currentStock}{m.unit}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">采购渠道平台</label>
                  <select
                    value={newOrderForm.platformName}
                    onChange={(e) => setNewOrderForm({ ...newOrderForm, platformName: e.target.value })}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                  >
                    <option value="美菜网 (企业餐饮供应链平台)">美菜网 (企业餐饮供应链平台)</option>
                    <option value="快驴进货 (美团餐饮供应链)">快驴进货 (美团餐饮供应链)</option>
                    <option value="冻品在线 (华东冷链集配)">冻品在线 (华东冷链集配)</option>
                    <option value="江桥批发大市场 (线下大宗档口)">江桥批发大市场 (线下大宗档口)</option>
                    <option value="农副产品批发市场小程序直订">农副产品批发市场小程序直订</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">采购方式</label>
                  <select
                    value={newOrderForm.procurementMethod}
                    onChange={(e) => setNewOrderForm({ ...newOrderForm, procurementMethod: e.target.value })}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                  >
                    <option value="平台采购">平台采购 (在线下单+冷链配送)</option>
                    <option value="批发市场自提">批发市场自提 (清晨现金/货到付款)</option>
                    <option value="批发市场小程序直订">批发市场小程序直订 (档口现称现发)</option>
                    <option value="基地源头直发">基地源头直发 (冷链专车)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">合作供应商 / 档口</label>
                  <input
                    type="text"
                    value={newOrderForm.supplier}
                    onChange={(e) => setNewOrderForm({ ...newOrderForm, supplier: e.target.value })}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">品牌名称</label>
                  <input
                    type="text"
                    placeholder="如：双汇 / 恒阳食品 / 泰森"
                    value={newOrderForm.brand}
                    onChange={(e) => setNewOrderForm({ ...newOrderForm, brand: e.target.value })}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                  />
                </div>
              </div>

              {/* 采购规格换算：克重 × 包数 × 件数 ≈ 公斤 */}
              <div className="bg-[#fdf6e3]/70 p-2.5 rounded-console border border-[#ecd9a8] space-y-2">
                <div className="flex items-center justify-between text-[11px] text-[#6b3900] font-bold">
                  <span>采购规格包装换算 (克重 × 包数 × 件数)</span>
                  <span className="tabular-nums text-[#244c35]">
                    折算总重 ≈ {((newOrderForm.specGramsPerPack * newOrderForm.specPacksPerBox * newOrderForm.specBoxes) / 1000).toFixed(2)} kg
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] text-text-secondary mb-0.5">单包克重 (g)</label>
                    <input
                      type="number"
                      value={newOrderForm.specGramsPerPack}
                      onChange={(e) => {
                        const grams = Number(e.target.value);
                        const totalKg = (grams * newOrderForm.specPacksPerBox * newOrderForm.specBoxes) / 1000;
                        setNewOrderForm({ ...newOrderForm, specGramsPerPack: grams, quantity: totalKg });
                      }}
                      className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2 py-1 tabular-nums text-xs text-text-prominent"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-text-secondary mb-0.5">每箱包数 (包)</label>
                    <input
                      type="number"
                      value={newOrderForm.specPacksPerBox}
                      onChange={(e) => {
                        const packs = Number(e.target.value);
                        const totalKg = (newOrderForm.specGramsPerPack * packs * newOrderForm.specBoxes) / 1000;
                        setNewOrderForm({ ...newOrderForm, specPacksPerBox: packs, quantity: totalKg });
                      }}
                      className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2 py-1 tabular-nums text-xs text-text-prominent"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-text-secondary mb-0.5">采购件数 (件/箱)</label>
                    <input
                      type="number"
                      value={newOrderForm.specBoxes}
                      onChange={(e) => {
                        const boxes = Number(e.target.value);
                        const totalKg = (newOrderForm.specGramsPerPack * newOrderForm.specPacksPerBox * boxes) / 1000;
                        setNewOrderForm({ ...newOrderForm, specBoxes: boxes, quantity: totalKg });
                      }}
                      className="w-full bg-card-bg border border-[#E2E2DF] rounded-console px-2 py-1 tabular-nums text-xs text-text-prominent"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">采购总量 ({newOrderForm.unit})</label>
                  <input
                    type="number"
                    value={newOrderForm.quantity}
                    onChange={(e) => setNewOrderForm({ ...newOrderForm, quantity: Number(e.target.value) })}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 tabular-nums font-bold text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">每公斤单价 (元/kg)</label>
                  <input
                    type="number"
                    value={newOrderForm.unitPrice}
                    onChange={(e) => {
                      const p = Number(e.target.value);
                      setNewOrderForm({ ...newOrderForm, unitPrice: p, pricePerKg: p });
                    }}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 tabular-nums text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">配送送达指定地点</label>
                  <input
                    type="text"
                    value={newOrderForm.destinationLocation}
                    onChange={(e) => setNewOrderForm({ ...newOrderForm, destinationLocation: e.target.value })}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#71767B] font-medium mb-1">产品标准号</label>
                  <input
                    type="text"
                    value={newOrderForm.standardCode}
                    onChange={(e) => setNewOrderForm({ ...newOrderForm, standardCode: e.target.value })}
                    className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-[#71767B] font-medium mb-1">订单要求与发货说明</label>
                <input
                  type="text"
                  value={newOrderForm.notes}
                  onChange={(e) => setNewOrderForm({ ...newOrderForm, notes: e.target.value })}
                  className="w-full bg-page-bg border border-[#E2E2DF] rounded-console px-2.5 py-1.5 text-xs text-text-prominent focus:outline-none focus:border-[#111827]"
                />
              </div>

              <div className="bg-[#F5F8FA] p-2.5 rounded-console border border-[#C9D8EC] flex items-center justify-between text-xs">
                <span className="text-[#1e40af] font-medium">预计订单总额：</span>
                <span className="tabular-nums font-bold text-[#3f4a5b] text-sm">
                  ¥{(newOrderForm.quantity * newOrderForm.unitPrice).toFixed(2)}
                </span>
              </div>
            </div>

            <div className="bg-page-bg px-4 py-2.5 border-t border-border-main flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsNewOrderModalOpen(false)}
                className="px-3 py-1 rounded-console bg-card-bg text-[#71767B] border border-[#E2E2DF] hover:bg-[#F6F6F4] cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleCreateNewOrder}
                className="px-3.5 py-1 rounded-console bg-dark-container text-white hover:bg-black font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Truck className="w-3.5 h-3.5 text-[#7f9fc4]" />
                <span>下发采购单</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: Material Template Library Modal (原料档案与安全库存模板调用中心) */}
      <MaterialTemplateModal
        isOpen={isTemplateModalOpen}
        onClose={() => setIsTemplateModalOpen(false)}
        existingMaterials={materials}
        onApplyTemplate={handleApplyTemplate}
        onApplyAndStockIn={handleApplyAndStockIn}
        onBatchApplyTemplates={handleBatchApplyTemplates}
        showToast={showToast}
      />

      {/* MODAL 6: Material Manual Stock-In (On-Shelf) Modal (商家手动验收入库上架) */}
      <MaterialStockInModal
        isOpen={isStockInModalOpen}
        onClose={() => {
          setIsStockInModalOpen(false);
          setStockInTargetMaterial(null);
        }}
        material={stockInTargetMaterial}
        onConfirmStockIn={handleConfirmStockIn}
      />

      {/* MODAL 7: Weight & Skewer Yield Calculator (重量除以数量测算器) */}
      <WeightSkewerCalculatorModal
        isOpen={isCalculatorOpen}
        onClose={() => setIsCalculatorOpen(false)}
        defaultKg={calcModalDefaultKg}
        defaultPricePerKg={calcModalDefaultPrice}
        defaultMaterialName={calcModalDefaultName}
      />

      {/* MODAL 8: Raw Material Skewer Processing & On-Sale Ledger (原料穿串与在售台账) */}
      <SkewerProcessingModal
        isOpen={isProcessingModalOpen}
        onClose={() => {
          setIsProcessingModalOpen(false);
          setProcessingTargetMaterial(null);
          setProcessingHighlightField(null);
        }}
        materials={materials}
        selectedMaterial={processingTargetMaterial}
        onConfirmProcessing={handleConfirmProcessing}
        showToast={showToast}
        highlightField={processingHighlightField}
      />

      {/* MODAL 9: Full Purchase Detail & Traceability Archive (全量采购商品资质溯源档案) */}
      <PurchaseDetailTraceModal
        isOpen={isTraceModalOpen}
        onClose={() => {
          setIsTraceModalOpen(false);
          setSelectedTraceRecord(null);
        }}
        record={selectedTraceRecord}
        onUpdateRecord={handleUpdateTraceRecord}
        showToast={showToast}
      />

      {/* 右侧折叠内嵌式多账号物料操作对比与版本恢复审计抽屉 */}
      <AccountAuditDrawer
        currentModule="materials"
        title="原料耗材操作审计与版本恢复"
        showToast={showToast}
        onRestoreSuccess={() => {
          showToast('原料数据已恢复至历史版本！');
        }}
      />
    </div>
  );
};
