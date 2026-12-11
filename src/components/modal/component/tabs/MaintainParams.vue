<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { NDatePicker, NInputNumber, NSelect, useMessage } from 'naive-ui';
import { AlertTriangle, Briefcase, Calendar, Clock8, History, ShieldCheck, User, Users } from 'lucide-vue-next';
import { getMaintainCompanyList, getMaintainGroupList } from '@/service/api/company/company';
import { fetchUserList } from '@/service/api/person/personApi';

interface Props {
  formData: Record<string, any>;
  isBatchMode?: boolean;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  (e: 'update:form-data', val: Record<string, any>): void;
}>();
const message = useMessage();

// 本地数据
const localFormData = reactive({
  company_id3: null as number | null,
  maintenance_group: null as number | null,
  maintenance_staff1: null as number | null,
  maintenance_staff2: null as number | null,
  main_maint_user_id: null as number | null,
  deputy_maint_user_id: null as number | null,
  maintain_type: 0,
  maintain_start_time: null as string | null,
  maintain_year: null as number | null,
  register_authority: ''
});

// 辅助函数
const toSafeNumber = (value: any): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isNaN(num) ? null : num;
};

const toSafeString = (value: any): string => {
  if (value === null || value === undefined) return '';
  return String(value);
};

/** null 表示未选择；0 表示明确指定为未指定，用于更新时清空 */
const toMaintUserId = (value: any): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.trunc(num);
};

// 监听父组件数据变化
watch(
  () => props.formData,
  newVal => {
    if (!newVal) return;
    localFormData.company_id3 = toSafeNumber(newVal.company_id3);
    localFormData.maintenance_group = toSafeNumber(newVal.maintenance_group);
    localFormData.maintenance_staff1 = toSafeNumber(newVal.maintenance_staff1);
    localFormData.maintenance_staff2 = toSafeNumber(newVal.maintenance_staff2);
    localFormData.main_maint_user_id = toMaintUserId(newVal.main_maint_user_id);
    localFormData.deputy_maint_user_id = toMaintUserId(newVal.deputy_maint_user_id);
    localFormData.maintain_type = toSafeNumber(newVal.maintain_type) ?? 0;
    localFormData.maintain_start_time = newVal.maintain_start_time || null;
    localFormData.maintain_year = toSafeNumber(newVal.maintain_year);
    localFormData.register_authority = toSafeString(newVal.register_authority);
  },
  { immediate: true, deep: true }
);

// 同步到父组件
const syncToParent = () => {
  emit('update:form-data', {
    ...props.formData,
    company_id3: localFormData.company_id3,
    maintenance_group: localFormData.maintenance_group,
    maintenance_staff1: localFormData.maintenance_staff1,
    maintenance_staff2: localFormData.maintenance_staff2,
    main_maint_user_id: localFormData.main_maint_user_id,
    deputy_maint_user_id: localFormData.deputy_maint_user_id,
    maintain_type: localFormData.maintain_type,
    maintain_start_time: localFormData.maintain_start_time,
    maintain_year: localFormData.maintain_year,
    register_authority: localFormData.register_authority
  });
};

// 更新字段
const updateField = (field: string, value: any) => {
  (localFormData as any)[field] = value;
  syncToParent();
};

const companyList = ref<{ label: string; value: number }[]>([]);
const groupList = ref<{ label: string; value: number }[]>([]);
const maintenanceGroup = ref<{ label: string; value: number }[]>([]);
const groupListRaw = ref<any[]>([]);
const maintStaffOptions = ref<{ label: string; value: number }[]>([]);
const maintStaffLoading = ref(false);
let maintStaffSerial = 0;

interface MaintSelectOption {
  label: string;
  value: number;
  disabled?: boolean;
}

const buildMaintOptions = (currentId: number | null, excludeId: number | null): MaintSelectOption[] => {
  const options: MaintSelectOption[] = [{ label: '未指定', value: 0 }];
  maintStaffOptions.value.forEach(item => {
    options.push({
      ...item,
      disabled: Boolean(excludeId && excludeId > 0 && item.value === excludeId)
    });
  });
  if (currentId && currentId > 0 && !options.some(item => item.value === currentId)) {
    options.push({
      label: `用户${currentId}（非本公司在职维保员）`,
      value: currentId,
      disabled: true
    });
  }
  return options;
};

const mainMaintOptions = computed(() =>
  buildMaintOptions(localFormData.main_maint_user_id, localFormData.deputy_maint_user_id)
);
const deputyMaintOptions = computed(() =>
  buildMaintOptions(localFormData.deputy_maint_user_id, localFormData.main_maint_user_id)
);

const isCompanyMaintainer = (userId: number | null) => {
  if (!userId || userId <= 0) return true;
  return maintStaffOptions.value.some(item => item.value === userId);
};

const validate = () => {
  const main = localFormData.main_maint_user_id || 0;
  const deputy = localFormData.deputy_maint_user_id || 0;
  if (maintStaffLoading.value && (main > 0 || deputy > 0)) {
    message.warning('维保人员列表加载中，请稍后再保存');
    return false;
  }
  if (!isCompanyMaintainer(main)) {
    message.warning('主维保员必须是该电梯维保公司的在职维保员');
    return false;
  }
  if (!isCompanyMaintainer(deputy)) {
    message.warning('副维保员必须是该电梯维保公司的在职维保员');
    return false;
  }
  return true;
};

defineExpose({ validate });

const fetchMaintStaff = async (companyId: number | null) => {
  const serial = ++maintStaffSerial;
  if (!companyId) {
    maintStaffOptions.value = [];
    return;
  }

  maintStaffLoading.value = true;
  try {
    const options: { label: string; value: number }[] = [];
    const limit = 100;
    let page = 1;
    let total = 0;

    do {
      const res = await fetchUserList({
        company_id: companyId,
        jobs: 1,
        is_use: 1,
        page,
        limit
      });
      if (serial !== maintStaffSerial) return;
      if (res?.data?.code !== 2000) break;

      const data = res.data.data as any;
      const list = Array.isArray(data) ? data : data?.list || [];
      total = Array.isArray(data) ? list.length : Number(data?.total || 0);

      list.forEach((item: any) => {
        const userId = Number(item.user_id);
        const jobs = item.jobs === undefined || item.jobs === null || item.jobs === '' ? 1 : Number(item.jobs);
        const inService =
          item.is_use === undefined || item.is_use === null || item.is_use === '' ? 1 : Number(item.is_use);
        const itemCompanyId = Number(item.company_id);
        const sameCompany = !itemCompanyId || itemCompanyId === Number(companyId);
        if (userId > 0 && jobs === 1 && inService === 1 && sameCompany) {
          const name = item.realname || item.user_name || `用户${userId}`;
          options.push({
            label: item.phone ? `${name}（${item.phone}）` : name,
            value: userId
          });
        }
      });

      if (!list.length || list.length < limit) break;
      page += 1;
    } while (page <= 20 && (total <= 0 || options.length < total));

    if (serial === maintStaffSerial) {
      maintStaffOptions.value = options;
    }
  } catch (error) {
    console.error(error);
    if (serial === maintStaffSerial) maintStaffOptions.value = [];
  } finally {
    if (serial === maintStaffSerial) maintStaffLoading.value = false;
  }
};

// 获取维保单位
const fetchCompanyList = async () => {
  const res = await getMaintainCompanyList();
  if (res?.data?.code === 2000) {
    companyList.value = res.data.data.map((item: any) => ({
      label: item.company_name,
      value: item.company_id
    }));
  }
};

// 获取维保小组
const fetchGroupList = async () => {
  if (!localFormData.company_id3) {
    groupList.value = [];
    groupListRaw.value = [];
    return;
  }

  const res = await getMaintainGroupList({
    company_id: localFormData.company_id3,
    name: ''
  });

  if (res?.data?.code === 2000) {
    const groups = res.data.data || [];
    groupListRaw.value = groups;

    if (groups.length === 0) {
      groupList.value = [{ label: '无可用小组', value: 0, disabled: true }];
      updateField('maintenance_group', null);
      maintenanceGroup.value = [];
      return;
    }

    groupList.value = groups.map((item: any) => ({
      label: item.group_name,
      value: item.group_id
    }));

    // 如果当前选中的小组不在新列表中，清空
    const stillExists = groups.some((g: any) => g.group_id === localFormData.maintenance_group);
    if (!stillExists) {
      updateField('maintenance_group', null);
    }
  }
};

// 切换维保小组 → 自动加载人员
const handleGroupChange = (groupId: number | null) => {
  if (!groupId) {
    maintenanceGroup.value = [];
    updateField('maintenance_staff1', null);
    updateField('maintenance_staff2', null);
    return;
  }

  const group = groupListRaw.value.find(item => Number(item.group_id) === Number(groupId));

  if (group?.maintainers && group.maintainers.length > 0) {
    maintenanceGroup.value = group.maintainers.map((user: any) => ({
      label: user.realname,
      value: user.user_id
    }));

    // 自动填充维保人员
    updateField('maintenance_staff1', maintenanceGroup.value[0]?.value ?? null);
    updateField('maintenance_staff2', maintenanceGroup.value[1]?.value ?? null);
  } else {
    maintenanceGroup.value = [];
    updateField('maintenance_staff1', null);
    updateField('maintenance_staff2', null);
  }
};

// 监听维保单位变化
watch(
  () => localFormData.company_id3,
  async (newVal, oldVal) => {
    if (newVal !== oldVal) {
      // 换了维保单位后，原公司的维保员不再可用；明确选择的「未指定」保留
      if (oldVal) {
        if (localFormData.main_maint_user_id) updateField('main_maint_user_id', null);
        if (localFormData.deputy_maint_user_id) updateField('deputy_maint_user_id', null);
      }
      // 清空小组和人员
      updateField('maintenance_group', null);
      updateField('maintenance_staff1', null);
      updateField('maintenance_staff2', null);
      await fetchGroupList();
      await fetchMaintStaff(newVal);
    }
  }
);

// 监听维保小组变化
watch(
  () => localFormData.maintenance_group,
  newVal => {
    handleGroupChange(newVal);
  }
);

onMounted(async () => {
  await fetchCompanyList();
  if (localFormData.company_id3) {
    await Promise.all([fetchGroupList(), fetchMaintStaff(localFormData.company_id3)]);
    if (localFormData.maintenance_group) {
      handleGroupChange(localFormData.maintenance_group);
    }
  }
});
</script>

<template>
  <div class="animate-in fade-in duration-500 space-y-12">
    <!-- 维保责任划分 -->
    <div class="space-y-6">
      <div class="flex items-center gap-3 border-b border-slate-100 pb-3">
        <div class="rounded-lg bg-sky-500/10 p-1.5 text-sky-500">
          <ShieldCheck :size="16" />
        </div>
        <h4 class="text-xs text-slate-500 font-black tracking-[0.2em] uppercase">维保责任划分</h4>
      </div>

      <div class="grid grid-cols-1 gap-6 lg:grid-cols-3 md:grid-cols-2 xl:grid-cols-4">
        <!-- 维保单位 -->
        <div class="space-y-1.5">
          <label class="flex items-center gap-1.5 pl-1 text-[10px] text-slate-400 font-black tracking-widest uppercase">
            <span class="text-rose-500">*</span>
            <Briefcase :size="12" class="text-slate-300" />
            维保单位
          </label>
          <NSelect
            :value="localFormData.company_id3"
            :options="companyList"
            class="rounded-[1.25rem] px-4 py-2.5 text-sm font-medium"
            @update:value="val => updateField('company_id3', val)"
          />
        </div>

        <!-- 维保小组 -->
        <div class="space-y-1.5">
          <label class="flex items-center gap-1.5 pl-1 text-[10px] text-slate-400 font-black tracking-widest uppercase">
            <Users :size="12" class="text-slate-300" />
            维保小组
          </label>
          <NSelect
            :value="localFormData.maintenance_group"
            :options="groupList"
            class="rounded-[1.25rem] px-4 py-2.5 text-sm font-medium"
            @update:value="val => updateField('maintenance_group', val)"
          />
        </div>

        <!-- 维保人员 1 -->
        <div class="space-y-1.5">
          <label class="flex items-center gap-1.5 pl-1 text-[10px] text-slate-400 font-black tracking-widest uppercase">
            <span class="text-rose-500">*</span>
            <User :size="12" class="text-slate-300" />
            维保人员 1
          </label>
          <NSelect
            :value="localFormData.maintenance_staff1"
            :options="maintenanceGroup"
            :disabled="true"
            class="rounded-[1.25rem] px-4 py-2.5 text-sm font-medium"
            @update:value="val => updateField('maintenance_staff1', val)"
          />
        </div>

        <!-- 维保人员 2 -->
        <div class="space-y-1.5">
          <label class="flex items-center gap-1.5 pl-1 text-[10px] text-slate-400 font-black tracking-widest uppercase">
            <User :size="12" class="text-slate-300" />
            维保人员 2
          </label>
          <NSelect
            :value="localFormData.maintenance_staff2"
            :options="maintenanceGroup"
            :disabled="true"
            class="rounded-[1.25rem] px-4 py-2.5 text-sm font-medium"
            @update:value="val => updateField('maintenance_staff2', val)"
          />
        </div>

        <!-- 主维保员 -->
        <div class="space-y-1.5">
          <label class="flex items-center gap-1.5 pl-1 text-[10px] text-slate-400 font-black tracking-widest uppercase">
            <User :size="12" class="text-slate-300" />
            主维保员
          </label>
          <NSelect
            :value="localFormData.main_maint_user_id"
            :options="mainMaintOptions"
            :loading="maintStaffLoading"
            :placeholder="isBatchMode ? '不修改' : '未指定'"
            filterable
            clearable
            class="rounded-[1.25rem] px-4 py-2.5 text-sm font-medium"
            @update:value="val => updateField('main_maint_user_id', val ?? null)"
          />
        </div>

        <!-- 副维保员 -->
        <div class="space-y-1.5">
          <label class="flex items-center gap-1.5 pl-1 text-[10px] text-slate-400 font-black tracking-widest uppercase">
            <User :size="12" class="text-slate-300" />
            副维保员
          </label>
          <NSelect
            :value="localFormData.deputy_maint_user_id"
            :options="deputyMaintOptions"
            :loading="maintStaffLoading"
            :placeholder="isBatchMode ? '不修改' : '未指定'"
            filterable
            clearable
            class="rounded-[1.25rem] px-4 py-2.5 text-sm font-medium"
            @update:value="val => updateField('deputy_maint_user_id', val ?? null)"
          />
        </div>
      </div>
      <p class="pl-1 text-[11px] text-slate-400 font-medium leading-relaxed">
        候选人来自该维保公司的在职维保员，主、副不能是同一人。
        <template v-if="isBatchMode">留空表示本次不修改，选择「未指定」会清空已有人员。</template>
        <template v-else>不选或选择「未指定」表示未指定。</template>
      </p>
    </div>

    <!-- 合同与生命周期 -->
    <div class="space-y-6">
      <div class="flex items-center gap-3 border-b border-slate-100 pb-3">
        <div class="rounded-lg bg-sky-500/10 p-1.5 text-sky-500">
          <History :size="16" />
        </div>
        <h4 class="text-xs text-slate-500 font-black tracking-[0.2em] uppercase">合同与生命周期</h4>
      </div>

      <div class="grid grid-cols-1 gap-6 lg:grid-cols-3 md:grid-cols-2 xl:grid-cols-4">
        <!-- 维保状态 -->
        <div class="space-y-1.5">
          <label class="flex items-center gap-1.5 pl-1 text-[10px] text-slate-400 font-black tracking-widest uppercase">
            <span class="text-rose-500">*</span>
            <History :size="12" class="text-slate-300" />
            维保状态
          </label>
          <NSelect
            :value="localFormData.maintain_type"
            :options="[
              { label: '正常', value: 1 },
              { label: '停保', value: 2 },
              { label: '临时停保', value: 3 }
            ]"
            class="rounded-[1.25rem] px-4 py-2.5 text-sm font-medium"
            @update:value="val => updateField('maintain_type', val)"
          />
        </div>

        <!-- 合同开始时间 -->
        <div class="space-y-1.5">
          <label class="flex items-center gap-1.5 pl-1 text-[10px] text-slate-400 font-black tracking-widest uppercase">
            <Calendar :size="12" class="text-slate-300" />
            合同开始时间
          </label>
          <NDatePicker
            :value="localFormData.maintain_start_time"
            type="date"
            value-format="yyyy-MM-dd"
            clearable
            class="w-full rounded-[1.25rem] px-4 py-2.5 text-sm font-medium"
            @update:value="val => updateField('maintain_start_time', val)"
          />
        </div>

        <!-- 维保年限 - 使用 NInputNumber -->
        <div class="space-y-1.5">
          <label class="flex items-center gap-1.5 pl-1 text-[10px] text-slate-400 font-black tracking-widest uppercase">
            <Clock8 :size="12" class="text-slate-300" />
            维保年限
          </label>
          <NInputNumber
            :value="localFormData.maintain_year"
            :min="0"
            :max="50"
            placeholder="请输入维保年限"
            class="w-full rounded-[1.25rem] px-4 py-2.5 text-sm font-medium"
            @update:value="val => updateField('maintain_year', val)"
          />
        </div>
      </div>
    </div>

    <!-- 合规性提醒 -->
    <div class="flex gap-4 border border-amber-500/10 rounded-[2rem] bg-amber-500/5 p-6">
      <div class="h-fit rounded-2xl bg-amber-500/20 p-3 text-amber-500">
        <AlertTriangle :size="20" />
      </div>
      <div>
        <h4 class="mb-1 text-xs text-amber-600 font-black tracking-widest uppercase">合规性提醒</h4>
        <p class="text-[11px] text-amber-600/80 font-medium leading-relaxed uppercase italic">
          维保人员变更将触发 LBS 电子围栏权限同步，请确保技师已在移动端完成生物识别录入。
        </p>
      </div>
    </div>
  </div>
</template>
