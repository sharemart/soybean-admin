<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue';
import { NInput, NInputNumber } from 'naive-ui';
import { Hash, Layers } from 'lucide-vue-next';

interface Props {
  formData: Record<string, any>;
  isBatchMode?: boolean;
}

const props = defineProps<Props>();
const emit = defineEmits(['update:form-data']);

// ⭐ 防止无限递归的标志
const isSyncing = ref(false);

// 辅助函数：转为安全数字
const toSafeNumber = (value: any): number => {
  if (value === null || value === undefined || value === '') return 0;
  const num = Number(value);
  return Number.isNaN(num) ? 0 : num;
};

const localFormData = reactive({
  above_ground_floor: 10, // 地上楼层数
  underground_floor: '', // 地下楼层（用户手动填写，多个用逗号分隔）
  floors: [] as Array<{ actual: number; display: string }>
});

// 生成默认楼层名称
const getDefaultFloorName = (floorNum: number): string => {
  if (floorNum < 0) return `B${Math.abs(floorNum)}`; // -1 变 B1, -2 变 B2
  if (floorNum === 0) return '1F'; // 兼容旧数据，0 默认为 1F
  return `${floorNum}F`;
};

// 解析用户手动填写的地下楼层（支持逗号/顿号/空格分隔）
const parseUndergroundFloors = (text: string): string[] => {
  if (!text) return [];
  return text
    .split(/[,，、\s]+/)
    .map(s => s.trim())
    .filter(Boolean);
};

// 从 floors 数组反推地下楼层文本（用于回显已有数据）
const getUndergroundText = (floors: Array<{ actual: number; display: string }>): string => {
  return floors
    .filter(f => f.actual < 0)
    .sort((a, b) => b.actual - a.actual)
    .map(f => f.display || getDefaultFloorName(f.actual))
    .join(',');
};

// 自动生成楼层（地下楼层由用户手动填写，不自动映射）
function generateFloors(aboveCount: number, undergroundText: string) {
  const safeAbove = toSafeNumber(aboveCount);
  const underNames = parseUndergroundFloors(undergroundText);

  if (safeAbove === 0 && underNames.length === 0) {
    localFormData.floors = [];
    return;
  }

  const newFloors: Array<{ actual: number; display: string }> = [];

  // 1. 地下楼层：完全来自用户手动填写
  underNames.forEach((name, index) => {
    newFloors.push({
      actual: -(index + 1),
      display: name
    });
  });

  // 2. 地上楼层：自动生成，保留用户已编辑的名称
  for (let i = 1; i <= safeAbove; i++) {
    const existingFloor = localFormData.floors.find(f => f.actual === i);
    newFloors.push({
      actual: i,
      display: existingFloor?.display || getDefaultFloorName(i)
    });
  }

  localFormData.floors = newFloors;
}

// ⭐ 监听父组件传入的数据（防止循环）
watch(
  () => props.formData,
  newVal => {
    if (isSyncing.value) return;
    if (!newVal) return;

    // 兼容老数据：如果传进来只有 total_floor
    const above = toSafeNumber(newVal.above_ground_floor ?? newVal.total_floor);
    // 地下楼层优先取手动填写的文本，否则从 floors 反推
    let under = typeof newVal.underground_floor === 'string' ? newVal.underground_floor : '';
    if (!under && Array.isArray(newVal.floors) && newVal.floors.length > 0) {
      under = getUndergroundText(newVal.floors);
    }

    if (localFormData.above_ground_floor !== above || localFormData.underground_floor !== under) {
      localFormData.above_ground_floor = above;
      localFormData.underground_floor = under;
      generateFloors(above, under);
    } else if (newVal.floors && Array.isArray(newVal.floors) && newVal.floors.length > 0) {
      // 同步用户的自定义名称
      const needUpdate = newVal.floors.some((f, i) => f.display !== localFormData.floors[i]?.display);
      if (needUpdate) {
        localFormData.floors = newVal.floors.map(f => ({
          actual: f.actual,
          display: f.display || getDefaultFloorName(f.actual)
        }));
      }
    }
  },
  { deep: true, immediate: true }
);

// 地上楼层数变化处理
const handleAboveChange = (value: number | null) => {
  if (isSyncing.value) return;
  localFormData.above_ground_floor = toSafeNumber(value);
  generateFloors(localFormData.above_ground_floor, localFormData.underground_floor);
  syncToParent();
};

// 地下楼层文本变化处理
const handleUndergroundChange = (value: string) => {
  if (isSyncing.value) return;
  localFormData.underground_floor = value ?? '';
  generateFloors(localFormData.above_ground_floor, localFormData.underground_floor);
  syncToParent();
};

// 楼层显示名称变化
const handleFloorDisplayChange = (index: number, value: string) => {
  if (isSyncing.value) return;
  if (localFormData.floors[index]) {
    localFormData.floors[index].display = value;
    // 若修改的是地下楼层，同步回“地下楼层”文本
    if (localFormData.floors[index].actual < 0) {
      localFormData.underground_floor = getUndergroundText(localFormData.floors);
    }
    syncToParent();
  }
};

// 同步到父组件
const syncToParent = () => {
  if (isSyncing.value) return;
  isSyncing.value = true;

  emit('update:form-data', {
    ...props.formData,
    above_ground_floor: localFormData.above_ground_floor,
    underground_floor: localFormData.underground_floor,
    total_floor: localFormData.above_ground_floor + parseUndergroundFloors(localFormData.underground_floor).length, // 保留总数兼容
    floors: JSON.parse(JSON.stringify(localFormData.floors))
  });

  setTimeout(() => {
    isSyncing.value = false;
  }, 0);
};

// 初始化
onMounted(() => {
  if (!props.formData.elevator_id && !props.isBatchMode && localFormData.floors.length === 0) {
    localFormData.above_ground_floor = 10;
    localFormData.underground_floor = ''; // 地下楼层由用户手动填写
    generateFloors(10, '');
    syncToParent();
  }
});
</script>

<template>
  <div class="animate-in fade-in duration-500 space-y-10">
    <!-- 楼层数设置区域 -->
    <div class="max-w-2xl flex gap-6">
      <!-- 地上楼层 -->
      <div class="flex-1 space-y-1.5">
        <div class="flex items-center justify-between pl-1">
          <label class="flex items-center gap-1.5 text-slate-400 font-black tracking-widest uppercase text-[10px]">
            <span class="text-rose-500">*</span>
            <Hash :size="12" class="text-slate-300" />
            地上楼层数
          </label>
        </div>
        <NInputNumber
          :value="localFormData.above_ground_floor"
          :disabled="props.isBatchMode"
          :min="0"
          :max="100"
          class="w-full rounded-[1.25rem] px-4 py-2.5 text-lg font-black font-mono"
          @update:value="handleAboveChange"
        />
      </div>

      <!-- 地下楼层 -->
      <div class="flex-1 space-y-1.5">
        <div class="flex items-center justify-between pl-1">
          <label class="flex items-center gap-1.5 text-slate-400 font-black tracking-widest uppercase text-[10px]">
            <Hash :size="12" class="text-slate-300" />
            地下楼层
          </label>
          <span class="text-slate-300 font-normal tracking-normal normal-case text-[10px]">多个用逗号分隔</span>
        </div>
        <NInput
          :value="localFormData.underground_floor"
          :disabled="props.isBatchMode"
          placeholder="如 B1,B2,B3"
          class="w-full rounded-[1.25rem] px-4 py-2.5 text-lg font-black font-mono"
          @update:value="handleUndergroundChange"
        />
      </div>
    </div>

    <!-- 映射表 -->
    <div class="border border-slate-100 rounded-[2.5rem] bg-white p-8 dark:border-slate-800 dark:bg-slate-950/40">
      <h4 class="mb-6 flex items-center gap-2 text-xs text-slate-400 font-black tracking-widest uppercase">
        <Layers :size="14" class="text-sky-500" />
        物理楼层与逻辑名称映射表
        <span class="ml-2 text-slate-300 font-normal tracking-normal normal-case text-[10px]">
          (双击输入框可手动修改特殊楼层名称)
        </span>
      </h4>
      <div class="grid grid-cols-2 gap-4 lg:grid-cols-6 md:grid-cols-4">
        <div
          v-for="(f, idx) in localFormData.floors"
          :key="f.actual"
          class="group flex items-center gap-2 border border-slate-200 rounded-2xl bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900"
        >
          <span class="w-6 text-slate-400 font-black font-mono text-[10px]">#{{ f.actual }}</span>
          <NInput
            :value="f.display"
            :disabled="props.isBatchMode"
            placeholder="手动输入"
            class="flex-1 border-b border-slate-200 border-dashed bg-transparent px-1 py-0.5 text-xs font-bold"
            @update:value="val => handleFloorDisplayChange(idx, val)"
          />
        </div>
      </div>
    </div>
  </div>
</template>
