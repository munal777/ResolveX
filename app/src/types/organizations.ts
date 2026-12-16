export type EquipmentCategory =
  | 'MEDICAL_DEVICE'
  | 'IT_HARDWARE'
  | 'NETWORK'
  | 'LAB_EQUIPMENT'
  | 'FACILITY'
  | 'OTHER'

export type EquipmentStatus = 'OPERATIONAL' | 'UNDER_MAINTENANCE' | 'OUT_OF_SERVICE'

export interface DepartmentSummary {
  id: number
  code: string
  name: string
}

export interface Department extends DepartmentSummary {
  description: string
  location: string
  is_active: boolean
  equipment_count: number
  created_at: string
  updated_at: string
}

export interface EquipmentSummary {
  id: number
  asset_tag: string
  name: string
  category: EquipmentCategory
  status: EquipmentStatus
  location_detail: string
}

export interface Equipment extends EquipmentSummary {
  department: number
  department_detail: DepartmentSummary
  serial_number: string
  is_active: boolean
  created_at: string
  updated_at: string
}
