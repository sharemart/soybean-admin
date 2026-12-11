import type { ApiResponse } from '@/service/api/types/common';

// ====================== 急修工单管理 ======================
/**
 * 急修单列表 - 请求参数
 */
export interface RepairOrderListParams {
  /** 页码，默认1 */
  page?: number;
  /** 每页条数，默认10 */
  limit?: number;
  /** 按状态筛选，0-4；不传则全部 */
  status?: number;
}

/**
 * 急修单列表 - 单条数据结构（根据你项目扩展）
 */
export type RepairOrderItem = object;

/** 急修单分页数据 */
export interface RepairOrderPageData {
  /** 列表数据 */
  list: RepairOrderItem[];
  /** 总条数 */
  total: number;
  /** 总页数 */
  pages: number;
}
export type RepairOrderListResponse = ApiResponse<RepairOrderPageData>;

/**
 * 急修单详情 - 请求参数
 */
export interface RepairOrderInfoParams {
  /** 工单ID */
  id: number;
}
export type RepairOrderInfoResponse = ApiResponse<Record<string, any>>;

/**
 * 审核记录 - 请求参数
 */
export interface RepairOrderLogsParams {
  /** 工单ID */
  id: number;
}

/**
 * 审核记录项
 */
export interface RepairOrderLogItem {
  id?: number;
  content?: string;
  create_time?: string;
  operator?: string;
}
export type RepairOrderLogsResponse = ApiResponse<{ list: RepairOrderLogItem[] }>;

/**
 * 急修单审核 - 请求参数
 */
export interface RepairOrderAuditParams {
  /** 工单ID */
  id: number;
  /** 1通过 0驳回 */
  status: number;
  /** 驳回原因，驳回时必填 */
  reject_reason?: string;
}
export type RepairOrderAuditResponse = ApiResponse<Record<string, any>>;

// ====================== 急修任务列表 ======================
/**
 * 急修任务列表 - 请求参数
 */
export interface UrgentTaskListParams {
  /** 页码，默认1 */
  page?: number;
  /** 每页条数，默认10，最大100 */
  limit?: number;
  /** 按电梯名称/编号/注册码/故障内容模糊搜索 */
  keyword?: string;
}

/**
 * 急修任务列表 - 单条任务数据
 */
export interface UrgentTaskItem {
  /** 任务唯一标识（如 iot-record-1001） */
  task_id: string;
  /** 来源系统（大控/浅水） */
  source_system: string;
  /** 故障类型（故障记录/故障告警/急修单） */
  fault_type: string;
  /** 电梯ID */
  elevator_id: number;
  /** 电梯名称 */
  elevator_name: string;
  /** 电梯编号 */
  elevator_number: string;
  /** 注册码 */
  register_code: string;
  /** 故障编码 */
  fault_code: string;
  /** 故障内容 */
  fault_content: string;
  /** 故障时间（Y-m-d H:i:s） */
  fault_time: string;
  /** 维保人员姓名 */
  maintainer_name?: string;
  /** 维保人员用户ID */
  maintainer_user_id?: string;
  /** 小区ID */
  village_id?: number;
  /** 小区名称 */
  village_name?: string;
  /** 维修类型（1待接警等） */
  repair_type?: number;
  /** 维修类型文本 */
  repair_type_text?: string;
}

/** 急修任务分页数据 */
export interface UrgentTaskPageData {
  /** 总条数 */
  total: number;
  /** 当前页码 */
  page: number;
  /** 每页条数 */
  limit: number;
  /** 急修任务列表 */
  list: UrgentTaskItem[];
}
export type UrgentTaskListResponse = ApiResponse<UrgentTaskPageData>;

// ====================== 急修单详情（ele_repair） ======================
/**
 * 急修单详情 - 请求参数
 * repair_id 与 task_id 二选一
 */
export interface UrgentTaskInfoParams {
  /** 急修单ID */
  repair_id?: number;
  /** 急修单号（ele_repair.repair_sn），也可用 repair_sn */
  task_id?: string;
}

/** 处理过程 */
export interface UrgentTaskLog {
  /** 时间（Y-m-d H:i:s） */
  time: string;
  /** 1报警 2审核 3接警 4到达现场 5维修完成 6误报确认 7故障结束 */
  type: number;
  /** 过程文案 */
  type_text: string;
}

/** 急修附件 */
export interface UrgentTaskAttachment {
  /** 文件ID */
  id: number;
  /** 文件相对路径 */
  file_url: string;
  /** 文件名称 */
  file_name: string;
  /** 文件格式 */
  file_format: string;
  /** 1视频 2音频 3图片 4文件 */
  file_type: number;
  /** 文件类型文案 */
  file_type_text: string;
}

/** 急修单详情 */
export interface UrgentTaskInfo {
  /** 急修单ID */
  repair_id: number;
  /** 急修单号（ele_repair.repair_sn） */
  task_id: string;
  /** 来源系统 */
  source_system: string;
  /** 故障类型（急修单） */
  fault_type: string;
  /** 报警方式：0系统生成 1人工报警 */
  fault_source: number;
  /** 报警方式文案 */
  fault_source_text: string;
  /** 电梯ID */
  elevator_id: number;
  /** 电梯名称 */
  elevator_name: string;
  /** 电梯编号 */
  elevator_number: string;
  /** 小区ID */
  village_id: number;
  /** 小区名称 */
  village_name: string;
  /** 电梯地址（省市区+详细地址） */
  address: string;
  /** 经度 */
  longitude: string;
  /** 纬度 */
  latitude: string;
  /** 注册码 */
  register_code: string;
  /** 故障编码 */
  fault_code: string;
  /** 故障显示代码（如 E01） */
  fault_display_code: string;
  /** 故障名称 */
  fault_name: string;
  /** 处理建议 */
  fault_solve: string;
  /** 故障内容 */
  fault_content: string;
  /** 故障属性ID */
  fault_attr: number;
  /** 故障属性，父级与子级以 - 连接 */
  fault_attr_text: string;
  /** 故障开始时间 */
  fault_time: string;
  /** 故障结束时间 */
  fault_end_time: string;
  /** 接单时间 */
  repair_time: string;
  /** 到达现场时间 */
  arrival_time: string;
  /** 急修单状态：0待审核 1待接警 2待处理 3到达现场 4维修完成 5误报 6自动修复 */
  repair_type: number;
  /** 急修单状态文案 */
  repair_type_text: string;
  /** 审核状态：1未审核 2已审核 */
  is_audit: number;
  /** 审核状态文案 */
  is_audit_text: string;
  /** 是否困人：0否 1是 */
  is_tiring: number;
  /** 是否困人文案 */
  is_tiring_text: string;
  /** 故障发生楼层 */
  repair_floor: string;
  /** 安全级别 */
  security_level: number;
  /** 安全级别文案 */
  security_level_text: string;
  /** 急修建议：1停梯 2运行 */
  suggest: number;
  /** 急修建议文案 */
  suggest_text: string;
  /** 是否更换零件：0未更换 1更换 */
  is_replace: number;
  /** 是否更换零件文案 */
  is_replace_text: string;
  /** 故障处理内容 */
  content: string;
  /** 维保单位ID */
  company_id: number;
  /** 维保单位名称 */
  company_name: string;
  /** 维保小组ID */
  group_id: number;
  /** 维保小组名称 */
  group_name: string;
  /** 维保人员ID，多人以/分隔 */
  maintainer_user_id: string;
  /** 维保人员姓名，多人以/分隔 */
  maintainer_name: string;
  /** 维保人员电话，多人以/分隔 */
  maintainer_phone: string;
  /** 报修人ID */
  fault_user_id: number;
  /** 报修人姓名 */
  fault_user_name: string;
  /** 安全员签字相对路径 */
  signature_img_one: string;
  /** 维保员签字相对路径 */
  signature_img_two: string;
  /** 物业签字相对路径 */
  signature_img_three: string;
  /** 是否已签字：0否 1是 */
  is_signature: number;
  /** 现场打卡照片首张相对路径 */
  clockin_img: string;
  /** 现场打卡照片相对路径列表 */
  clockin_imgs: string[];
  /** 处理过程 */
  logs: UrgentTaskLog[];
  /** 急修附件 */
  attachments: UrgentTaskAttachment[];
}
export type UrgentTaskInfoResponse = ApiResponse<UrgentTaskInfo>;

// ====================== 录入人工急修单 ======================
/**
 * 急修订单录入 - 请求参数（Body）
 */
export interface CreateUrgentRepairParams {
  /** 电梯ID */
  elevator_id: number;
  /** 故障描述（与后台 artificial_repair/add 一致） */
  syn: string;
  /** 是否困人：0 否 1 是，默认 0 */
  is_tiring?: number;
  /** 维保人员用户ID。有值时急修单绑定该维保人员并只通知此人；不传则按电梯维保小组绑定并通知小组成员 */
  user_id?: number;
}
export type CreateUrgentRepairResponse = ApiResponse<{
  /** 新建故障单 repair_id */
  repair_id: number;
  /** 绑定的维保人员ID，未指定时为 0 */
  user_id: number;
}>;

// ====================== 状态字典下拉 ======================
/**
 * 状态字典业务数据
 */
export interface StatusMapData {
  list: Array<{
    status: number;
    label: string;
  }>;
}
export type StatusMapResponse = ApiResponse<StatusMapData>;

// ====================== 维保维修配件申请流程 ======================
/**
 * 维保维修流程列表查询 - 请求参数（Query）
 */
export interface GetMaintainRepairFlowListParams {
  /** 页码 */
  page: number;
  /** 每页条数 */
  limit: number;
  /** 状态筛选，默认0 */
  status?: number;
}
export type GetMaintainRepairFlowListResponse = ApiResponse<Record<string, any> | object>;

/**
 * 维保维修流程详情（含配件行） - 请求参数（Query）
 */
export interface GetMaintainRepairFlowInfoParams {
  /** 详情ID */
  id: number;
}
export type GetMaintainRepairFlowInfoResponse = ApiResponse<object>;

/**
 * 维保维修流程 - 流程日志 - 请求参数（Query）
 */
export interface GetMaintainRepairFlowLogsParams {
  /** flow id */
  id: number;
}
export type GetMaintainRepairFlowLogsResponse = ApiResponse<object>;

/**
 * 配件明细子项
 */
export interface RepairPartItem {
  /** 配件名称 */
  part_name: string;
  /** 配件数量 */
  qty: number;
  /** 配件单价 */
  unit_price: string | number;
}

/**
 * 维保人员发起申请 - 请求参数（Body）
 */
export interface MaintainRepairFlowApplyParams {
  /** 电梯ID */
  elevator_id: number;
  /** 故障/申请说明 */
  fault_desc: string;
  /** 拟更换配件说明 */
  part_desc: string;
  /** 配件图片 */
  part_img: File;
  /** 关联故障单 */
  repair_id: number;
}
export type MaintainRepairFlowApplyResponse = ApiResponse<object>;

/**
 * 小组长审核 - 请求参数（Body）
 */
export interface LeaderAuditMaintainRepairFlowParams {
  /** 流程ID */
  id: number;
  /** 审核结果：1通过 0驳回 */
  pass: number;
  /** 驳回原因 */
  reject_reason: string;
}
export type LeaderAuditMaintainRepairFlowResponse = ApiResponse<object>;

/**
 * 文员提交报价 - 请求参数（Body）
 */
export interface ClerkQuoteMaintainRepairFlowParams {
  /** 流程ID */
  id: number;
  /** 是否涉及收费配件 0否 1是 */
  need_fee: number;
  /** 报价总金额 */
  quote_amount: string | number;
  /** 报价备注 */
  quote_remark: string;
  /** 配件明细数组，格式：[{part_name,qty,unit_price}] */
  parts: RepairPartItem[];
}
export type ClerkQuoteMaintainRepairFlowResponse = ApiResponse<object>;

/**
 * 文员驳回 - 请求参数（Body）
 */
export interface ClerkRejectMaintainRepairFlowParams {
  /** 流程ID */
  id: number;
  /** 驳回原因 */
  reject_reason: string;
}
export type ClerkRejectMaintainRepairFlowResponse = ApiResponse<object>;

/**
 * 维保人员确认与业主沟通结果 - 请求参数（Body）
 */
export interface MaintainerDecisionMaintainRepairFlowParams {
  /** 流程ID */
  id: number;
  /** 沟通结果：1继续 0不继续 */
  continue: number;
  /** 业主确认说明 */
  owner_decision_note: string;
}
export type MaintainerDecisionMaintainRepairFlowResponse = ApiResponse<object>;

/**
 * 文员填写采购/配件申请说明 - 请求参数（Body）
 */
export interface ClerkSaveProcurementMaintainRepairFlowParams {
  /** 流程ID */
  id: number;
  /** 采购/配件申请说明 */
  procurement_note: string;
}
export type ClerkSaveProcurementMaintainRepairFlowResponse = ApiResponse<object>;

/**
 * 文员确认配件已到货 - 请求参数（Body）
 */
export interface ClerkPartsArrivedMaintainRepairFlowParams {
  /** 流程ID */
  id: number;
}
export type ClerkPartsArrivedMaintainRepairFlowResponse = ApiResponse<object>;

/**
 * 维保人员确认安装完成并结案 - 请求参数（Body）
 */
export interface MaintainerCompleteInstallParams {
  /** 流程ID */
  id: number;
  /** 结案备注 */
  close_remark: string;
}
export type MaintainerCompleteInstallResponse = ApiResponse<object>;
