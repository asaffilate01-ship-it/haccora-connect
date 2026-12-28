export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      activity_logs: {
        Row: {
          action: string
          created_at: string
          entity: string | null
          entity_id: string | null
          id: string
          idempotency_key: string | null
          location_id: string | null
          meta: Json | null
          organization_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          entity?: string | null
          entity_id?: string | null
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          meta?: Json | null
          organization_id?: string | null
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          entity?: string | null
          entity_id?: string | null
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          meta?: Json | null
          organization_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_logs_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_activity_logs_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      alerts: {
        Row: {
          created_at: string
          id: string
          idempotency_key: string | null
          kind: string
          location_id: string | null
          message: string | null
          organization_id: string | null
          read_at: string | null
          severity: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          idempotency_key?: string | null
          kind: string
          location_id?: string | null
          message?: string | null
          organization_id?: string | null
          read_at?: string | null
          severity?: string
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          idempotency_key?: string | null
          kind?: string
          location_id?: string | null
          message?: string | null
          organization_id?: string | null
          read_at?: string | null
          severity?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "alerts_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alerts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_alerts_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      api_clients: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          last_used_at: string | null
          name: string
          organization_id: string
          public_key: string
          revoked_at: string | null
          scopes: string[]
          secret_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          last_used_at?: string | null
          name: string
          organization_id?: string
          public_key: string
          revoked_at?: string | null
          scopes?: string[]
          secret_hash: string
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          last_used_at?: string | null
          name?: string
          organization_id?: string
          public_key?: string
          revoked_at?: string | null
          scopes?: string[]
          secret_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_clients_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_check_schedules: {
        Row: {
          active: boolean
          asset_id: string
          created_at: string
          created_by: string
          event_type: string
          frequency_days: number
          id: string
          instructions: string | null
          last_completed_at: string | null
          location_id: string | null
          maximum_value: number | null
          measured_unit: string | null
          minimum_value: number | null
          name: string
          next_due_at: string
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          asset_id: string
          created_at?: string
          created_by?: string
          event_type?: string
          frequency_days: number
          id?: string
          instructions?: string | null
          last_completed_at?: string | null
          location_id?: string | null
          maximum_value?: number | null
          measured_unit?: string | null
          minimum_value?: number | null
          name: string
          next_due_at: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          asset_id?: string
          created_at?: string
          created_by?: string
          event_type?: string
          frequency_days?: number
          id?: string
          instructions?: string | null
          last_completed_at?: string | null
          location_id?: string | null
          maximum_value?: number | null
          measured_unit?: string | null
          minimum_value?: number | null
          name?: string
          next_due_at?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "asset_check_schedules_asset_org"
            columns: ["asset_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "asset_check_schedules_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_check_schedules_location_org"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "asset_check_schedules_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_events: {
        Row: {
          asset_id: string
          corrective_action: string | null
          created_at: string
          event_type: string
          id: string
          idempotency_key: string | null
          location_id: string | null
          measured_unit: string | null
          measured_value: number | null
          next_due_at: string | null
          notes: string | null
          organization_id: string
          outcome: string
          recorded_at: string
          recorded_by: string
          recorded_by_name: string
          scan_accuracy_metres: number | null
          scan_latitude: number | null
          scan_longitude: number | null
          scan_recorded_at: string | null
          scan_session_id: string | null
          schedule_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          corrective_action?: string | null
          created_at?: string
          event_type: string
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          measured_unit?: string | null
          measured_value?: number | null
          next_due_at?: string | null
          notes?: string | null
          organization_id: string
          outcome: string
          recorded_at?: string
          recorded_by?: string
          recorded_by_name?: string
          scan_accuracy_metres?: number | null
          scan_latitude?: number | null
          scan_longitude?: number | null
          scan_recorded_at?: string | null
          scan_session_id?: string | null
          schedule_id?: string | null
          title: string
        }
        Update: {
          asset_id?: string
          corrective_action?: string | null
          created_at?: string
          event_type?: string
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          measured_unit?: string | null
          measured_value?: number | null
          next_due_at?: string | null
          notes?: string | null
          organization_id?: string
          outcome?: string
          recorded_at?: string
          recorded_by?: string
          recorded_by_name?: string
          scan_accuracy_metres?: number | null
          scan_latitude?: number | null
          scan_longitude?: number | null
          scan_recorded_at?: string | null
          scan_session_id?: string | null
          schedule_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "asset_events_asset_org"
            columns: ["asset_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "asset_events_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_events_location_org"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "asset_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_events_scan_session_id_fkey"
            columns: ["scan_session_id"]
            isOneToOne: false
            referencedRelation: "asset_scans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_events_schedule_org"
            columns: ["schedule_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "asset_check_schedules"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      asset_scans: {
        Row: {
          accuracy_metres: number | null
          asset_id: string
          client_scanned_at: string | null
          created_at: string
          id: string
          latitude: number | null
          location_id: string | null
          longitude: number | null
          organization_id: string
          qr_token: string
          scanned_at: string
          scanner_name: string
          scanner_user_id: string
          source: string
        }
        ComputedFields: never
        Insert: {
          accuracy_metres?: number | null
          asset_id: string
          client_scanned_at?: string | null
          created_at?: string
          id?: string
          latitude?: number | null
          location_id?: string | null
          longitude?: number | null
          organization_id: string
          qr_token: string
          scanned_at?: string
          scanner_name?: string
          scanner_user_id: string
          source: string
        }
        Update: {
          accuracy_metres?: number | null
          asset_id?: string
          client_scanned_at?: string | null
          created_at?: string
          id?: string
          latitude?: number | null
          location_id?: string | null
          longitude?: number | null
          organization_id?: string
          qr_token?: string
          scanned_at?: string
          scanner_name?: string
          scanner_user_id?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "asset_scans_asset_org"
            columns: ["asset_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "asset_scans_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_scans_location_org"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "asset_scans_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      assets: {
        Row: {
          asset_code: string
          category: string | null
          created_at: string
          created_by: string | null
          id: string
          idempotency_key: string | null
          last_service_at: string | null
          location: string | null
          location_id: string | null
          manufacturer: string | null
          model: string | null
          name: string
          next_service_at: string | null
          notes: string | null
          organization_id: string | null
          purchase_date: string | null
          qr_token: string
          retired_at: string | null
          serial: string | null
          status: string
          updated_at: string
          warranty_expires_at: string | null
        }
        ComputedFields: never
        Insert: {
          asset_code: string
          category?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          idempotency_key?: string | null
          last_service_at?: string | null
          location?: string | null
          location_id?: string | null
          manufacturer?: string | null
          model?: string | null
          name: string
          next_service_at?: string | null
          notes?: string | null
          organization_id?: string | null
          purchase_date?: string | null
          qr_token?: string
          retired_at?: string | null
          serial?: string | null
          status?: string
          updated_at?: string
          warranty_expires_at?: string | null
        }
        Update: {
          asset_code?: string
          category?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          idempotency_key?: string | null
          last_service_at?: string | null
          location?: string | null
          location_id?: string | null
          manufacturer?: string | null
          model?: string | null
          name?: string
          next_service_at?: string | null
          notes?: string | null
          organization_id?: string | null
          purchase_date?: string | null
          qr_token?: string
          retired_at?: string | null
          serial?: string | null
          status?: string
          updated_at?: string
          warranty_expires_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assets_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_assets_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      audit_events: {
        Row: {
          action: string
          actor_id: string | null
          after_data: Json | null
          before_data: Json | null
          entity: string
          entity_id: string | null
          id: string
          location_id: string | null
          occurred_at: string
          organization_id: string
          previous_hash: string | null
          record_hash: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          entity: string
          entity_id?: string | null
          id?: string
          location_id?: string | null
          occurred_at?: string
          organization_id: string
          previous_hash?: string | null
          record_hash: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          entity?: string
          entity_id?: string | null
          id?: string
          location_id?: string | null
          occurred_at?: string
          organization_id?: string
          previous_hash?: string | null
          record_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_events_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_audit_event_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      audits: {
        Row: {
          audit_type: string
          created_at: string
          id: string
          idempotency_key: string | null
          location_id: string | null
          notes: string | null
          organization_id: string | null
          performed_at: string
          performed_by: string | null
          score: number | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audit_type?: string
          created_at?: string
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          notes?: string | null
          organization_id?: string | null
          performed_at?: string
          performed_by?: string | null
          score?: number | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          audit_type?: string
          created_at?: string
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          notes?: string | null
          organization_id?: string | null
          performed_at?: string
          performed_by?: string | null
          score?: number | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "audits_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audits_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_audits_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      backup_restore_drills: {
        Row: {
          completed_at: string | null
          created_at: string
          environment: string
          evidence_storage_path: string | null
          id: string
          notes: string | null
          organization_id: string
          performed_by: string
          recovery_point_minutes: number | null
          recovery_time_minutes: number | null
          started_at: string
          status: string
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          environment: string
          evidence_storage_path?: string | null
          id?: string
          notes?: string | null
          organization_id: string
          performed_by: string
          recovery_point_minutes?: number | null
          recovery_time_minutes?: number | null
          started_at: string
          status?: string
          verified_by?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          environment?: string
          evidence_storage_path?: string | null
          id?: string
          notes?: string | null
          organization_id?: string
          performed_by?: string
          recovery_point_minutes?: number | null
          recovery_time_minutes?: number | null
          started_at?: string
          status?: string
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "backup_restore_drills_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_events: {
        Row: {
          created_at: string
          event_type: string
          id: string
          livemode: boolean
          occurred_at: string
          organization_id: string | null
          payload: NonNullable<Json>
          payload_sha256: string
          processed_at: string | null
          processing_error: string | null
          processing_status: string
          provider: string
          provider_event_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          livemode?: boolean
          occurred_at: string
          organization_id?: string | null
          payload: NonNullable<Json>
          payload_sha256: string
          processed_at?: string | null
          processing_error?: string | null
          processing_status?: string
          provider?: string
          provider_event_id: string
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          livemode?: boolean
          occurred_at?: string
          organization_id?: string | null
          payload?: NonNullable<Json>
          payload_sha256?: string
          processed_at?: string | null
          processing_error?: string | null
          processing_status?: string
          provider?: string
          provider_event_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      calibration_logs: {
        Row: {
          created_at: string
          deviation_c: number | null
          device: string
          id: string
          idempotency_key: string | null
          location_id: string | null
          measured_c: number | null
          method: string
          next_due: string | null
          notes: string | null
          organization_id: string | null
          passed: boolean
          performed_at: string
          performed_by: string | null
          reference_c: number | null
          serial_no: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deviation_c?: number | null
          device: string
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          measured_c?: number | null
          method?: string
          next_due?: string | null
          notes?: string | null
          organization_id?: string | null
          passed?: boolean
          performed_at?: string
          performed_by?: string | null
          reference_c?: number | null
          serial_no?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deviation_c?: number | null
          device?: string
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          measured_c?: number | null
          method?: string
          next_due?: string | null
          notes?: string | null
          organization_id?: string | null
          passed?: boolean
          performed_at?: string
          performed_by?: string | null
          reference_c?: number | null
          serial_no?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calibration_logs_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calibration_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_calibration_logs_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      checks: {
        Row: {
          completed_at: string | null
          created_at: string
          id: string
          idempotency_key: string | null
          kind: string
          location_id: string | null
          note: string | null
          organization_id: string | null
          status: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          kind: string
          location_id?: string | null
          note?: string | null
          organization_id?: string | null
          status?: string
          title: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          kind?: string
          location_id?: string | null
          note?: string | null
          organization_id?: string | null
          status?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checks_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_checks_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      chemicals: {
        Row: {
          created_at: string
          ghs_pictograms: string[] | null
          hazard_class: string | null
          id: string
          idempotency_key: string | null
          location_id: string | null
          name: string
          next_review: string | null
          notes: string | null
          organization_id: string | null
          ppe_required: string | null
          reviewed_on: string | null
          sds_url: string | null
          storage_location: string | null
          supplier: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ghs_pictograms?: string[] | null
          hazard_class?: string | null
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          name: string
          next_review?: string | null
          notes?: string | null
          organization_id?: string | null
          ppe_required?: string | null
          reviewed_on?: string | null
          sds_url?: string | null
          storage_location?: string | null
          supplier?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          ghs_pictograms?: string[] | null
          hazard_class?: string | null
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          name?: string
          next_review?: string | null
          notes?: string | null
          organization_id?: string | null
          ppe_required?: string | null
          reviewed_on?: string | null
          sds_url?: string | null
          storage_location?: string | null
          supplier?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chemicals_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chemicals_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_chemicals_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      cleaning_completions: {
        Row: {
          completed_at: string
          completed_by: string
          created_at: string
          id: string
          idempotency_key: string | null
          location_id: string | null
          notes: string | null
          organization_id: string
          result: string
          task_area_snapshot: string
          task_id: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          completed_by: string
          created_at?: string
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          notes?: string | null
          organization_id: string
          result?: string
          task_area_snapshot: string
          task_id?: string | null
        }
        Update: {
          completed_at?: string
          completed_by?: string
          created_at?: string
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          notes?: string | null
          organization_id?: string
          result?: string
          task_area_snapshot?: string
          task_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_completion_location_org"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "cleaning_completion_task_org"
            columns: ["task_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "cleaning_tasks"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "cleaning_completions_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cleaning_completions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cleaning_completions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "cleaning_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaning_tasks: {
        Row: {
          active: boolean
          area: string
          chemical: string | null
          colour_code: string | null
          contact_minutes: number | null
          created_at: string
          created_by: string
          frequency: string
          id: string
          instruction: string
          location_id: string | null
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          area: string
          chemical?: string | null
          colour_code?: string | null
          contact_minutes?: number | null
          created_at?: string
          created_by: string
          frequency?: string
          id?: string
          instruction: string
          location_id?: string | null
          organization_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          area?: string
          chemical?: string | null
          colour_code?: string | null
          contact_minutes?: number | null
          created_at?: string
          created_by?: string
          frequency?: string
          id?: string
          instruction?: string
          location_id?: string | null
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_task_location_org"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "cleaning_tasks_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cleaning_tasks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      complaints: {
        Row: {
          channel: string | null
          closed_at: string | null
          contact: string | null
          created_at: string
          description: string
          guest_name: string | null
          id: string
          idempotency_key: string | null
          kind: string
          location_id: string | null
          occurred_at: string
          organization_id: string | null
          resolution: string | null
          severity: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel?: string | null
          closed_at?: string | null
          contact?: string | null
          created_at?: string
          description: string
          guest_name?: string | null
          id?: string
          idempotency_key?: string | null
          kind?: string
          location_id?: string | null
          occurred_at?: string
          organization_id?: string | null
          resolution?: string | null
          severity?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          channel?: string | null
          closed_at?: string | null
          contact?: string | null
          created_at?: string
          description?: string
          guest_name?: string | null
          id?: string
          idempotency_key?: string | null
          kind?: string
          location_id?: string | null
          occurred_at?: string
          organization_id?: string | null
          resolution?: string | null
          severity?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "complaints_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "complaints_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_complaints_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      compliance_content_versions: {
        Row: {
          body: NonNullable<Json>
          content_key: string
          created_at: string
          id: string
          jurisdiction: string
          official_source_url: string
          published_at: string | null
          retired_at: string | null
          source_reviewed_at: string
          specialist_approved_at: string | null
          specialist_approved_by: string | null
          title: string
          version: string
        }
        ComputedFields: never
        Insert: {
          body?: NonNullable<Json>
          content_key: string
          created_at?: string
          id?: string
          jurisdiction: string
          official_source_url: string
          published_at?: string | null
          retired_at?: string | null
          source_reviewed_at: string
          specialist_approved_at?: string | null
          specialist_approved_by?: string | null
          title: string
          version: string
        }
        Update: {
          body?: NonNullable<Json>
          content_key?: string
          created_at?: string
          id?: string
          jurisdiction?: string
          official_source_url?: string
          published_at?: string | null
          retired_at?: string | null
          source_reviewed_at?: string
          specialist_approved_at?: string | null
          specialist_approved_by?: string | null
          title?: string
          version?: string
        }
        Relationships: []
      }
      contact_requests: {
        Row: {
          business_name: string | null
          consent_at: string
          created_at: string
          email: string
          enquiry_type: string
          first_name: string
          id: string
          last_name: string
          locale: string
          message: string | null
          phone: string | null
          site_count: number | null
          source_ip_hash: string
          status: string
          updated_at: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          business_name?: string | null
          consent_at: string
          created_at?: string
          email: string
          enquiry_type?: string
          first_name: string
          id?: string
          last_name: string
          locale?: string
          message?: string | null
          phone?: string | null
          site_count?: number | null
          source_ip_hash: string
          status?: string
          updated_at?: string
          user_agent?: string | null
        }
        Update: {
          business_name?: string | null
          consent_at?: string
          created_at?: string
          email?: string
          enquiry_type?: string
          first_name?: string
          id?: string
          last_name?: string
          locale?: string
          message?: string | null
          phone?: string | null
          site_count?: number | null
          source_ip_hash?: string
          status?: string
          updated_at?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      corrective_action_events: {
        Row: {
          action_id: string
          actor_id: string | null
          event_type: string
          id: string
          note: string | null
          occurred_at: string
          organization_id: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action_id: string
          actor_id?: string | null
          event_type: string
          id?: string
          note?: string | null
          occurred_at?: string
          organization_id?: string
          payload?: NonNullable<Json>
        }
        Update: {
          action_id?: string
          actor_id?: string | null
          event_type?: string
          id?: string
          note?: string | null
          occurred_at?: string
          organization_id?: string
          payload?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "corrective_action_events_action_id_fkey"
            columns: ["action_id"]
            isOneToOne: false
            referencedRelation: "corrective_actions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "corrective_action_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      corrective_actions: {
        Row: {
          category: string
          closed_at: string | null
          completed_at: string | null
          corrective_action: string | null
          created_at: string
          created_by: string
          description: string
          due_at: string | null
          escalated_at: string | null
          evidence: NonNullable<Json>
          id: string
          immediate_action: string | null
          location_id: string | null
          organization_id: string
          owner_id: string | null
          preventive_action: string | null
          root_cause: string | null
          severity: string
          source_id: string
          source_table: string
          status: string
          updated_at: string
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          closed_at?: string | null
          completed_at?: string | null
          corrective_action?: string | null
          created_at?: string
          created_by?: string
          description: string
          due_at?: string | null
          escalated_at?: string | null
          evidence?: NonNullable<Json>
          id?: string
          immediate_action?: string | null
          location_id?: string | null
          organization_id?: string
          owner_id?: string | null
          preventive_action?: string | null
          root_cause?: string | null
          severity?: string
          source_id: string
          source_table: string
          status?: string
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          category?: string
          closed_at?: string | null
          completed_at?: string | null
          corrective_action?: string | null
          created_at?: string
          created_by?: string
          description?: string
          due_at?: string | null
          escalated_at?: string | null
          evidence?: NonNullable<Json>
          id?: string
          immediate_action?: string | null
          location_id?: string | null
          organization_id?: string
          owner_id?: string | null
          preventive_action?: string | null
          root_cause?: string | null
          severity?: string
          source_id?: string
          source_table?: string
          status?: string
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "corrective_actions_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "corrective_actions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_corrective_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      daily_diary_entries: {
        Row: {
          closing_checks: NonNullable<Json>
          corrective_actions: string
          created_at: string
          created_by: string
          diary_date: string
          id: string
          location_id: string
          opening_checks: NonNullable<Json>
          organization_id: string
          problems: string
          signed_off_at: string | null
          signed_off_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closing_checks?: NonNullable<Json>
          corrective_actions?: string
          created_at?: string
          created_by?: string
          diary_date?: string
          id?: string
          location_id: string
          opening_checks?: NonNullable<Json>
          organization_id: string
          problems?: string
          signed_off_at?: string | null
          signed_off_by?: string | null
          updated_at?: string
        }
        Update: {
          closing_checks?: NonNullable<Json>
          corrective_actions?: string
          created_at?: string
          created_by?: string
          diary_date?: string
          id?: string
          location_id?: string
          opening_checks?: NonNullable<Json>
          organization_id?: string
          problems?: string
          signed_off_at?: string | null
          signed_off_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_diary_entries_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_diary_entries_organization_id_location_id_fkey"
            columns: ["organization_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      device_push_tokens: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          organization_id: string
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          organization_id: string
          platform: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          organization_id?: string
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_push_tokens_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_push_token_membership"
            columns: ["organization_id", "user_id"]
            isOneToOne: false
            referencedRelation: "organization_memberships"
            referencedColumns: ["organization_id", "user_id"]
          },
        ]
      }
      device_sessions: {
        Row: {
          assurance_level: string
          device_label: string
          first_seen_at: string
          id: string
          ip_hash: string | null
          last_seen_at: string
          organization_id: string
          platform: string
          revoked_at: string | null
          session_fingerprint: string
          user_agent_hash: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assurance_level?: string
          device_label: string
          first_seen_at?: string
          id?: string
          ip_hash?: string | null
          last_seen_at?: string
          organization_id: string
          platform?: string
          revoked_at?: string | null
          session_fingerprint: string
          user_agent_hash?: string | null
          user_id: string
        }
        Update: {
          assurance_level?: string
          device_label?: string
          first_seen_at?: string
          id?: string
          ip_hash?: string | null
          last_seen_at?: string
          organization_id?: string
          platform?: string
          revoked_at?: string | null
          session_fingerprint?: string
          user_agent_hash?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_sessions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dishbee_runtime_connections: {
        Row: {
          actor_user_id: string
          created_at: string
          dishbee_tenant_id: string
          id: string
          last_error: string | null
          last_event_at: string | null
          metadata: NonNullable<Json>
          organization_id: string
          status: string
          token_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          created_at?: string
          dishbee_tenant_id: string
          id?: string
          last_error?: string | null
          last_event_at?: string | null
          metadata?: NonNullable<Json>
          organization_id: string
          status?: string
          token_hash: string
          updated_at?: string
        }
        Update: {
          actor_user_id?: string
          created_at?: string
          dishbee_tenant_id?: string
          id?: string
          last_error?: string | null
          last_event_at?: string | null
          metadata?: NonNullable<Json>
          organization_id?: string
          status?: string
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dishbee_runtime_connections_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dishbee_runtime_entity_maps: {
        Row: {
          connection_id: string
          dishbee_entity_id: string
          dishbee_entity_type: string
          haccora_entity_id: string
          haccora_entity_type: string
          metadata: NonNullable<Json>
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          connection_id: string
          dishbee_entity_id: string
          dishbee_entity_type: string
          haccora_entity_id: string
          haccora_entity_type: string
          metadata?: NonNullable<Json>
          organization_id: string
          updated_at?: string
        }
        Update: {
          connection_id?: string
          dishbee_entity_id?: string
          dishbee_entity_type?: string
          haccora_entity_id?: string
          haccora_entity_type?: string
          metadata?: NonNullable<Json>
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dishbee_runtime_entity_maps_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "dishbee_runtime_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dishbee_runtime_entity_maps_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dishbee_runtime_events: {
        Row: {
          connection_id: string
          error: string | null
          event_key: string
          event_type: string
          haccora_location_id: string | null
          id: string
          organization_id: string
          payload: NonNullable<Json>
          processed_at: string | null
          received_at: string
          status: string
          subject_id: string
          subject_type: string
          target_id: string | null
          target_table: string | null
        }
        ComputedFields: never
        Insert: {
          connection_id: string
          error?: string | null
          event_key: string
          event_type: string
          haccora_location_id?: string | null
          id?: string
          organization_id: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          received_at?: string
          status?: string
          subject_id: string
          subject_type: string
          target_id?: string | null
          target_table?: string | null
        }
        Update: {
          connection_id?: string
          error?: string | null
          event_key?: string
          event_type?: string
          haccora_location_id?: string | null
          id?: string
          organization_id?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          received_at?: string
          status?: string
          subject_id?: string
          subject_type?: string
          target_id?: string | null
          target_table?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dishbee_runtime_events_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "dishbee_runtime_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dishbee_runtime_events_haccora_location_id_fkey"
            columns: ["haccora_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dishbee_runtime_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dishbee_runtime_locations: {
        Row: {
          active: boolean
          connection_id: string
          created_at: string
          dishbee_location_id: string
          haccora_location_id: string
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          connection_id: string
          created_at?: string
          dishbee_location_id: string
          haccora_location_id: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          connection_id?: string
          created_at?: string
          dishbee_location_id?: string
          haccora_location_id?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dishbee_runtime_locations_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "dishbee_runtime_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dishbee_runtime_locations_haccora_location_id_fkey"
            columns: ["haccora_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dishbee_runtime_locations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dishbee_trace_batch_links: {
        Row: {
          attribution: string
          batch_id: string
          evidence_note: string
          id: string
          location_id: string
          order_line_id: string
          organization_id: string
          reviewed_at: string
          reviewed_by: string
        }
        ComputedFields: never
        Insert: {
          attribution?: string
          batch_id: string
          evidence_note: string
          id?: string
          location_id: string
          order_line_id: string
          organization_id: string
          reviewed_at?: string
          reviewed_by: string
        }
        Update: {
          attribution?: string
          batch_id?: string
          evidence_note?: string
          id?: string
          location_id?: string
          order_line_id?: string
          organization_id?: string
          reviewed_at?: string
          reviewed_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "dishbee_trace_batch_links_batch_id_organization_id_locatio_fkey"
            columns: ["batch_id", "organization_id", "location_id"]
            isOneToOne: false
            referencedRelation: "traceability_batches"
            referencedColumns: ["id", "organization_id", "location_id"]
          },
          {
            foreignKeyName: "dishbee_trace_batch_links_order_line_id_organization_id_lo_fkey"
            columns: ["order_line_id", "organization_id", "location_id"]
            isOneToOne: false
            referencedRelation: "dishbee_trace_order_lines"
            referencedColumns: ["id", "organization_id", "location_id"]
          },
        ]
      }
      dishbee_trace_order_lines: {
        Row: {
          id: string
          item_name: string
          location_id: string
          menu_item_id: string | null
          order_id: string
          organization_id: string
          quantity: number
          source_line_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          item_name: string
          location_id: string
          menu_item_id?: string | null
          order_id: string
          organization_id: string
          quantity: number
          source_line_id: string
        }
        Update: {
          id?: string
          item_name?: string
          location_id?: string
          menu_item_id?: string | null
          order_id?: string
          organization_id?: string
          quantity?: number
          source_line_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dishbee_trace_order_lines_order_id_organization_id_locatio_fkey"
            columns: ["order_id", "organization_id", "location_id"]
            isOneToOne: false
            referencedRelation: "dishbee_trace_orders"
            referencedColumns: ["id", "organization_id", "location_id"]
          },
        ]
      }
      dishbee_trace_orders: {
        Row: {
          connection_id: string
          event_hash: string
          event_key: string
          id: string
          location_id: string
          occurred_at: string
          order_reference: string
          organization_id: string
          received_at: string
          source_status: string
        }
        ComputedFields: never
        Insert: {
          connection_id: string
          event_hash: string
          event_key: string
          id?: string
          location_id: string
          occurred_at: string
          order_reference: string
          organization_id: string
          received_at?: string
          source_status?: string
        }
        Update: {
          connection_id?: string
          event_hash?: string
          event_key?: string
          id?: string
          location_id?: string
          occurred_at?: string
          order_reference?: string
          organization_id?: string
          received_at?: string
          source_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "dishbee_trace_orders_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "dishbee_runtime_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dishbee_trace_orders_organization_id_location_id_fkey"
            columns: ["organization_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      documents: {
        Row: {
          archived_at: string | null
          category: string
          created_at: string
          document_kind: string | null
          expires_at: string | null
          file_size: number | null
          file_url: string | null
          id: string
          idempotency_key: string | null
          issued_on: string | null
          location_id: string | null
          mime_type: string | null
          organization_id: string | null
          sha256: string | null
          storage_path: string | null
          subject_user_id: string | null
          title: string
          user_id: string
          version: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          category: string
          created_at?: string
          document_kind?: string | null
          expires_at?: string | null
          file_size?: number | null
          file_url?: string | null
          id?: string
          idempotency_key?: string | null
          issued_on?: string | null
          location_id?: string | null
          mime_type?: string | null
          organization_id?: string | null
          sha256?: string | null
          storage_path?: string | null
          subject_user_id?: string | null
          title: string
          user_id: string
          version?: string | null
        }
        Update: {
          archived_at?: string | null
          category?: string
          created_at?: string
          document_kind?: string | null
          expires_at?: string | null
          file_size?: number | null
          file_url?: string | null
          id?: string
          idempotency_key?: string | null
          issued_on?: string | null
          location_id?: string | null
          mime_type?: string | null
          organization_id?: string | null
          sha256?: string | null
          storage_path?: string | null
          subject_user_id?: string | null
          title?: string
          user_id?: string
          version?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_documents_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      dokuvera_connections: {
        Row: {
          created_at: string
          created_by: string
          disabled_at: string | null
          dokuvera_project_id: string
          enabled: boolean
          id: string
          location_id: string
          organization_id: string
          project_label: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          disabled_at?: string | null
          dokuvera_project_id: string
          enabled?: boolean
          id?: string
          location_id: string
          organization_id: string
          project_label: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          disabled_at?: string | null
          dokuvera_project_id?: string
          enabled?: boolean
          id?: string
          location_id?: string
          organization_id?: string
          project_label?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dokuvera_connections_location_id_organization_id_fkey"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "dokuvera_connections_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dokuvera_evidence: {
        Row: {
          captured_at: string
          connection_id: string
          created_at: string
          file_size: number
          gps_accuracy_m: number | null
          gps_lat: number | null
          gps_lng: number | null
          id: string
          location_id: string
          location_label: string | null
          media_type: string
          mime_type: string
          organization_id: string
          received_at: string
          sha256: string
          source_event_id: string
          source_media_id: string
          source_metadata: NonNullable<Json>
          source_original_sha256: string | null
          source_project_id: string
          source_user_id: string | null
          storage_path: string
          text_notes: string | null
          updated_at: string
          voice_file_size: number | null
          voice_mime_type: string | null
          voice_sha256: string | null
          voice_storage_path: string | null
          voice_transcript: string | null
        }
        ComputedFields: never
        Insert: {
          captured_at: string
          connection_id: string
          created_at?: string
          file_size: number
          gps_accuracy_m?: number | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          location_id: string
          location_label?: string | null
          media_type: string
          mime_type: string
          organization_id: string
          received_at?: string
          sha256: string
          source_event_id: string
          source_media_id: string
          source_metadata?: NonNullable<Json>
          source_original_sha256?: string | null
          source_project_id: string
          source_user_id?: string | null
          storage_path: string
          text_notes?: string | null
          updated_at?: string
          voice_file_size?: number | null
          voice_mime_type?: string | null
          voice_sha256?: string | null
          voice_storage_path?: string | null
          voice_transcript?: string | null
        }
        Update: {
          captured_at?: string
          connection_id?: string
          created_at?: string
          file_size?: number
          gps_accuracy_m?: number | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          location_id?: string
          location_label?: string | null
          media_type?: string
          mime_type?: string
          organization_id?: string
          received_at?: string
          sha256?: string
          source_event_id?: string
          source_media_id?: string
          source_metadata?: NonNullable<Json>
          source_original_sha256?: string | null
          source_project_id?: string
          source_user_id?: string | null
          storage_path?: string
          text_notes?: string | null
          updated_at?: string
          voice_file_size?: number | null
          voice_mime_type?: string | null
          voice_sha256?: string | null
          voice_storage_path?: string | null
          voice_transcript?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dokuvera_evidence_connection_id_organization_id_fkey"
            columns: ["connection_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "dokuvera_connections"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "dokuvera_evidence_location_id_organization_id_fkey"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "dokuvera_evidence_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dokuvera_evidence_source_event_id_fkey"
            columns: ["source_event_id"]
            isOneToOne: false
            referencedRelation: "dokuvera_webhook_events"
            referencedColumns: ["event_id"]
          },
        ]
      }
      dokuvera_webhook_events: {
        Row: {
          attempts: number
          connection_id: string | null
          created_at: string
          event_id: string
          event_type: string
          failure_reason: string | null
          id: string
          organization_id: string | null
          payload_sha256: string
          processed_at: string | null
          source_timestamp: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          connection_id?: string | null
          created_at?: string
          event_id: string
          event_type: string
          failure_reason?: string | null
          id?: string
          organization_id?: string | null
          payload_sha256: string
          processed_at?: string | null
          source_timestamp: string
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          connection_id?: string | null
          created_at?: string
          event_id?: string
          event_type?: string
          failure_reason?: string | null
          id?: string
          organization_id?: string | null
          payload_sha256?: string
          processed_at?: string | null
          source_timestamp?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dokuvera_webhook_events_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "dokuvera_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dokuvera_webhook_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      expiry_items: {
        Row: {
          batch: string | null
          created_at: string
          expires_on: string
          id: string
          idempotency_key: string | null
          location: string | null
          location_id: string | null
          name: string
          note: string | null
          organization_id: string | null
          qty: number | null
          status: string
          unit: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          batch?: string | null
          created_at?: string
          expires_on: string
          id?: string
          idempotency_key?: string | null
          location?: string | null
          location_id?: string | null
          name: string
          note?: string | null
          organization_id?: string | null
          qty?: number | null
          status?: string
          unit?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          batch?: string | null
          created_at?: string
          expires_on?: string
          id?: string
          idempotency_key?: string | null
          location?: string | null
          location_id?: string | null
          name?: string
          note?: string | null
          organization_id?: string | null
          qty?: number | null
          status?: string
          unit?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expiry_items_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expiry_items_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_expiry_items_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      expo_push_receipts: {
        Row: {
          attempts: number
          completed_at: string | null
          created_at: string
          next_attempt_at: string
          organization_id: string
          provider_error: string | null
          status: string
          ticket_id: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          next_attempt_at?: string
          organization_id: string
          provider_error?: string | null
          status?: string
          ticket_id: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          next_attempt_at?: string
          organization_id?: string
          provider_error?: string | null
          status?: string
          ticket_id?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expo_push_receipts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      file_scan_jobs: {
        Row: {
          attempts: number
          completed_at: string | null
          created_at: string
          document_id: string
          id: string
          last_error: string | null
          locked_at: string | null
          next_attempt_at: string
          organization_id: string
          provider_reference: string | null
          result: NonNullable<Json>
          status: string
          storage_path: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          document_id: string
          id?: string
          last_error?: string | null
          locked_at?: string | null
          next_attempt_at?: string
          organization_id: string
          provider_reference?: string | null
          result?: NonNullable<Json>
          status?: string
          storage_path: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          document_id?: string
          id?: string
          last_error?: string | null
          locked_at?: string | null
          next_attempt_at?: string
          organization_id?: string
          provider_reference?: string | null
          result?: NonNullable<Json>
          status?: string
          storage_path?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "file_scan_jobs_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: true
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "file_scan_jobs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      food_hygiene_qualifications: {
        Row: {
          certificate_reference: string
          completed_on: string
          document_id: string
          id: string
          membership_id: string
          organization_id: string
          provider: string
          provider_expires_on: string | null
          qualification_level: number
          qualification_title: string
          renewal_due_on: string
          revocation_reason: string | null
          revoked_at: string | null
          revoked_by: string | null
          source_sha256: string
          subject_user_id: string
          verified_at: string
          verified_by: string
        }
        ComputedFields: never
        Insert: {
          certificate_reference: string
          completed_on: string
          document_id: string
          id?: string
          membership_id: string
          organization_id: string
          provider: string
          provider_expires_on?: string | null
          qualification_level: number
          qualification_title: string
          renewal_due_on: string
          revocation_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          source_sha256: string
          subject_user_id: string
          verified_at?: string
          verified_by: string
        }
        Update: {
          certificate_reference?: string
          completed_on?: string
          document_id?: string
          id?: string
          membership_id?: string
          organization_id?: string
          provider?: string
          provider_expires_on?: string | null
          qualification_level?: number
          qualification_title?: string
          renewal_due_on?: string
          revocation_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          source_sha256?: string
          subject_user_id?: string
          verified_at?: string
          verified_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "food_hygiene_qualifications_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "food_hygiene_qualifications_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "organization_memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "food_hygiene_qualifications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      franchise_invites: {
        Row: {
          cancelled_at: string | null
          code_hash: string
          consumed_at: string | null
          created_at: string
          created_by: string
          expires_at: string
          headquarters_id: string
          id: string
          management_mode: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          created_by: string
          expires_at: string
          headquarters_id: string
          id?: string
          management_mode: string
        }
        Update: {
          cancelled_at?: string | null
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          created_by?: string
          expires_at?: string
          headquarters_id?: string
          id?: string
          management_mode?: string
        }
        Relationships: [
          {
            foreignKeyName: "franchise_invites_headquarters_id_fkey"
            columns: ["headquarters_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      franchise_links: {
        Row: {
          accepted_at: string
          accepted_by: string
          franchisee_id: string
          headquarters_id: string
          id: string
          invitation_id: string
          management_mode: string
          revoked_at: string | null
          revoked_by: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          accepted_by: string
          franchisee_id: string
          headquarters_id: string
          id?: string
          invitation_id: string
          management_mode: string
          revoked_at?: string | null
          revoked_by?: string | null
        }
        Update: {
          accepted_at?: string
          accepted_by?: string
          franchisee_id?: string
          headquarters_id?: string
          id?: string
          invitation_id?: string
          management_mode?: string
          revoked_at?: string | null
          revoked_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "franchise_links_franchisee_id_fkey"
            columns: ["franchisee_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "franchise_links_headquarters_id_fkey"
            columns: ["headquarters_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "franchise_links_invitation_id_fkey"
            columns: ["invitation_id"]
            isOneToOne: true
            referencedRelation: "franchise_invites"
            referencedColumns: ["id"]
          },
        ]
      }
      fsa_prospects: {
        Row: {
          address_line_1: string | null
          address_line_2: string | null
          address_line_3: string | null
          address_line_4: string | null
          assigned_to: string | null
          awaiting_inspection: boolean
          business_name: string
          business_type: string | null
          business_type_id: number | null
          contact_email: string | null
          contact_name: string | null
          created_at: string
          email_marketing_permitted: boolean
          fhrs_id: string
          id: string
          last_contacted_at: string | null
          latitude: number | null
          legal_entity_type: string
          local_authority: string | null
          longitude: number | null
          new_rating_pending: boolean
          notes: string | null
          outreach_status: string
          phone: string | null
          postcode: string | null
          rating_date: string | null
          rating_value: string | null
          score_confidence: number | null
          score_hygiene: number | null
          score_structural: number | null
          synced_at: string
          tps_checked_at: string | null
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address_line_1?: string | null
          address_line_2?: string | null
          address_line_3?: string | null
          address_line_4?: string | null
          assigned_to?: string | null
          awaiting_inspection?: boolean
          business_name: string
          business_type?: string | null
          business_type_id?: number | null
          contact_email?: string | null
          contact_name?: string | null
          created_at?: string
          email_marketing_permitted?: boolean
          fhrs_id: string
          id?: string
          last_contacted_at?: string | null
          latitude?: number | null
          legal_entity_type?: string
          local_authority?: string | null
          longitude?: number | null
          new_rating_pending?: boolean
          notes?: string | null
          outreach_status?: string
          phone?: string | null
          postcode?: string | null
          rating_date?: string | null
          rating_value?: string | null
          score_confidence?: number | null
          score_hygiene?: number | null
          score_structural?: number | null
          synced_at?: string
          tps_checked_at?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          address_line_1?: string | null
          address_line_2?: string | null
          address_line_3?: string | null
          address_line_4?: string | null
          assigned_to?: string | null
          awaiting_inspection?: boolean
          business_name?: string
          business_type?: string | null
          business_type_id?: number | null
          contact_email?: string | null
          contact_name?: string | null
          created_at?: string
          email_marketing_permitted?: boolean
          fhrs_id?: string
          id?: string
          last_contacted_at?: string | null
          latitude?: number | null
          legal_entity_type?: string
          local_authority?: string | null
          longitude?: number | null
          new_rating_pending?: boolean
          notes?: string | null
          outreach_status?: string
          phone?: string | null
          postcode?: string | null
          rating_date?: string | null
          rating_value?: string | null
          score_confidence?: number | null
          score_hygiene?: number | null
          score_structural?: number | null
          synced_at?: string
          tps_checked_at?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      fsa_sync_runs: {
        Row: {
          business_type_id: number | null
          error_message: string | null
          fetched_count: number
          finished_at: string | null
          id: string
          inserted_count: number
          local_authority: string | null
          started_at: string
          started_by: string | null
          status: string
          updated_count: number
        }
        ComputedFields: never
        Insert: {
          business_type_id?: number | null
          error_message?: string | null
          fetched_count?: number
          finished_at?: string | null
          id?: string
          inserted_count?: number
          local_authority?: string | null
          started_at?: string
          started_by?: string | null
          status?: string
          updated_count?: number
        }
        Update: {
          business_type_id?: number | null
          error_message?: string | null
          fetched_count?: number
          finished_at?: string | null
          id?: string
          inserted_count?: number
          local_authority?: string | null
          started_at?: string
          started_by?: string | null
          status?: string
          updated_count?: number
        }
        Relationships: []
      }
      goods_in_logs: {
        Row: {
          allergen_label_ok: boolean | null
          batch_lot: string | null
          best_before: string | null
          condition_ok: boolean | null
          corrective_action: string | null
          created_at: string
          delivery_reference: string | null
          delivery_temp_c: number | null
          id: string
          idempotency_key: string | null
          location_id: string | null
          notes: string | null
          organization_id: string | null
          packaging_ok: boolean | null
          photo_url: string | null
          product: string
          quantity: number | null
          received_at: string
          status: string
          stock_posting_eligible: boolean
          supplier: string
          temp_ok: boolean | null
          unit: string | null
          updated_at: string
          use_by: string | null
          user_id: string
          stock_receipt_identity: string | null
        }
        ComputedFields: "stock_receipt_identity"
        Insert: {
          allergen_label_ok?: boolean | null
          batch_lot?: string | null
          best_before?: string | null
          condition_ok?: boolean | null
          corrective_action?: string | null
          created_at?: string
          delivery_reference?: string | null
          delivery_temp_c?: number | null
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          notes?: string | null
          organization_id?: string | null
          packaging_ok?: boolean | null
          photo_url?: string | null
          product: string
          quantity?: number | null
          received_at?: string
          status?: string
          stock_posting_eligible?: boolean
          supplier: string
          temp_ok?: boolean | null
          unit?: string | null
          updated_at?: string
          use_by?: string | null
          user_id: string
        }
        Update: {
          allergen_label_ok?: boolean | null
          batch_lot?: string | null
          best_before?: string | null
          condition_ok?: boolean | null
          corrective_action?: string | null
          created_at?: string
          delivery_reference?: string | null
          delivery_temp_c?: number | null
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          notes?: string | null
          organization_id?: string | null
          packaging_ok?: boolean | null
          photo_url?: string | null
          product?: string
          quantity?: number | null
          received_at?: string
          status?: string
          stock_posting_eligible?: boolean
          supplier?: string
          temp_ok?: boolean | null
          unit?: string | null
          updated_at?: string
          use_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_goods_in_logs_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "goods_in_logs_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goods_in_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      haccp_flow_runs: {
        Row: {
          captured_at: string | null
          ccp_unit: string | null
          ccp_value: number | null
          corrective_action: string | null
          created_at: string
          flow_key: string
          geo_accuracy: number | null
          geo_lat: number | null
          geo_lng: number | null
          id: string
          idempotency_key: string | null
          in_range: boolean | null
          location: string | null
          location_id: string | null
          notes: string | null
          organization_id: string | null
          performed_at: string
          performed_by: string | null
          photo_path: string | null
          product: string | null
          status: string
          steps: NonNullable<Json>
          target_max: number | null
          target_min: number | null
          title: string
        }
        ComputedFields: never
        Insert: {
          captured_at?: string | null
          ccp_unit?: string | null
          ccp_value?: number | null
          corrective_action?: string | null
          created_at?: string
          flow_key: string
          geo_accuracy?: number | null
          geo_lat?: number | null
          geo_lng?: number | null
          id?: string
          idempotency_key?: string | null
          in_range?: boolean | null
          location?: string | null
          location_id?: string | null
          notes?: string | null
          organization_id?: string | null
          performed_at?: string
          performed_by?: string | null
          photo_path?: string | null
          product?: string | null
          status?: string
          steps?: NonNullable<Json>
          target_max?: number | null
          target_min?: number | null
          title: string
        }
        Update: {
          captured_at?: string | null
          ccp_unit?: string | null
          ccp_value?: number | null
          corrective_action?: string | null
          created_at?: string
          flow_key?: string
          geo_accuracy?: number | null
          geo_lat?: number | null
          geo_lng?: number | null
          id?: string
          idempotency_key?: string | null
          in_range?: boolean | null
          location?: string | null
          location_id?: string | null
          notes?: string | null
          organization_id?: string | null
          performed_at?: string
          performed_by?: string | null
          photo_path?: string | null
          product?: string | null
          status?: string
          steps?: NonNullable<Json>
          target_max?: number | null
          target_min?: number | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_haccp_flow_runs_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "haccp_flow_runs_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "haccp_flow_runs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      haccp_hazards: {
        Row: {
          control: string
          corrective_action: string | null
          created_at: string
          created_by: string | null
          critical_limit: string | null
          hazard: string
          id: string
          idempotency_key: string | null
          is_ccp: boolean
          location_id: string | null
          monitoring: string | null
          organization_id: string | null
          status: string
          step: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          control: string
          corrective_action?: string | null
          created_at?: string
          created_by?: string | null
          critical_limit?: string | null
          hazard: string
          id?: string
          idempotency_key?: string | null
          is_ccp?: boolean
          location_id?: string | null
          monitoring?: string | null
          organization_id?: string | null
          status?: string
          step: string
          updated_at?: string
        }
        Update: {
          control?: string
          corrective_action?: string | null
          created_at?: string
          created_by?: string | null
          critical_limit?: string | null
          hazard?: string
          id?: string
          idempotency_key?: string | null
          is_ccp?: boolean
          location_id?: string | null
          monitoring?: string | null
          organization_id?: string | null
          status?: string
          step?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_haccp_hazards_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "haccp_hazards_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "haccp_hazards_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      haccp_plan_versions: {
        Row: {
          approval_statement: string | null
          approved_at: string | null
          approved_by: string | null
          content_hash: string | null
          created_at: string
          created_by: string
          id: string
          location_id: string | null
          organization_id: string
          plan: NonNullable<Json>
          status: string
          submitted_at: string | null
          submitted_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          approval_statement?: string | null
          approved_at?: string | null
          approved_by?: string | null
          content_hash?: never
          created_at?: string
          created_by?: string
          id?: string
          location_id?: string | null
          organization_id?: string
          plan: NonNullable<Json>
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
          version: number
        }
        Update: {
          approval_statement?: string | null
          approved_at?: string | null
          approved_by?: string | null
          content_hash?: never
          created_at?: string
          created_by?: string
          id?: string
          location_id?: string | null
          organization_id?: string
          plan?: NonNullable<Json>
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "fk_haccp_version_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "haccp_plan_versions_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "haccp_plan_versions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      health_register: {
        Row: {
          clearance_note: string | null
          cleared_at: string | null
          cleared_by: string | null
          created_at: string
          expires_on: string | null
          fitness_cleared_on: string | null
          id: string
          idempotency_key: string | null
          issued_on: string | null
          kind: string
          location_id: string | null
          notes: string | null
          organization_id: string | null
          reported_by: string
          staff_name: string
          status: string
          symptoms: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          clearance_note?: string | null
          cleared_at?: string | null
          cleared_by?: string | null
          created_at?: string
          expires_on?: string | null
          fitness_cleared_on?: string | null
          id?: string
          idempotency_key?: string | null
          issued_on?: string | null
          kind?: string
          location_id?: string | null
          notes?: string | null
          organization_id?: string | null
          reported_by?: string
          staff_name: string
          status?: string
          symptoms?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          clearance_note?: string | null
          cleared_at?: string | null
          cleared_by?: string | null
          created_at?: string
          expires_on?: string | null
          fitness_cleared_on?: string | null
          id?: string
          idempotency_key?: string | null
          issued_on?: string | null
          kind?: string
          location_id?: string | null
          notes?: string | null
          organization_id?: string | null
          reported_by?: string
          staff_name?: string
          status?: string
          symptoms?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_health_register_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "health_register_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_register_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      high_risk_action_requests: {
        Row: {
          action: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          executed_at: string | null
          expires_at: string
          id: string
          organization_id: string
          payload: NonNullable<Json>
          reason: string
          requested_by: string
          resource_id: string | null
          resource_type: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          executed_at?: string | null
          expires_at?: string
          id?: string
          organization_id: string
          payload?: NonNullable<Json>
          reason: string
          requested_by: string
          resource_id?: string | null
          resource_type?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          action?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          executed_at?: string | null
          expires_at?: string
          id?: string
          organization_id?: string
          payload?: NonNullable<Json>
          reason?: string
          requested_by?: string
          resource_id?: string | null
          resource_type?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "high_risk_action_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      incidents: {
        Row: {
          closed_at: string | null
          created_at: string
          description: string | null
          evidence: NonNullable<Json>
          id: string
          idempotency_key: string | null
          kind: string
          location_id: string | null
          occurred_at: string
          organization_id: string | null
          root_cause: string | null
          severity: string
          status: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          created_at?: string
          description?: string | null
          evidence?: NonNullable<Json>
          id?: string
          idempotency_key?: string | null
          kind: string
          location_id?: string | null
          occurred_at?: string
          organization_id?: string | null
          root_cause?: string | null
          severity?: string
          status?: string
          title: string
          user_id: string
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          description?: string | null
          evidence?: NonNullable<Json>
          id?: string
          idempotency_key?: string | null
          kind?: string
          location_id?: string | null
          occurred_at?: string
          organization_id?: string | null
          root_cause?: string | null
          severity?: string
          status?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_incidents_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "incidents_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incidents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ingredient_change_requests: {
        Row: {
          applied_snapshot: Json | null
          evidence_reference: string
          expected_version: string
          id: string
          ingredient_id: string
          organization_id: string
          previous_snapshot: Json | null
          proposed_allergens: string[]
          proposed_may_contain: string[]
          proposed_statement: string
          proposed_version: string
          reason: string
          requested_at: string
          requested_by: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          applied_snapshot?: Json | null
          evidence_reference: string
          expected_version?: string
          id?: string
          ingredient_id: string
          organization_id: string
          previous_snapshot?: Json | null
          proposed_allergens?: string[]
          proposed_may_contain?: string[]
          proposed_statement: string
          proposed_version: string
          reason: string
          requested_at?: string
          requested_by?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          applied_snapshot?: Json | null
          evidence_reference?: string
          expected_version?: string
          id?: string
          ingredient_id?: string
          organization_id?: string
          previous_snapshot?: Json | null
          proposed_allergens?: string[]
          proposed_may_contain?: string[]
          proposed_statement?: string
          proposed_version?: string
          reason?: string
          requested_at?: string
          requested_by?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ingredient_change_requests_ingredient_fk"
            columns: ["ingredient_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "ingredient_change_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ingredients: {
        Row: {
          allergens: string[]
          created_at: string
          id: string
          ingredient_statement: string | null
          may_contain: string[]
          name: string
          organization_id: string
          reviewed_at: string | null
          specification_document_id: string | null
          specification_version: string | null
          supplier_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allergens?: string[]
          created_at?: string
          id?: string
          ingredient_statement?: string | null
          may_contain?: string[]
          name: string
          organization_id?: string
          reviewed_at?: string | null
          specification_document_id?: string | null
          specification_version?: string | null
          supplier_id?: string | null
          updated_at?: string
        }
        Update: {
          allergens?: string[]
          created_at?: string
          id?: string
          ingredient_statement?: string | null
          may_contain?: string[]
          name?: string
          organization_id?: string
          reviewed_at?: string | null
          specification_document_id?: string | null
          specification_version?: string | null
          supplier_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_ingredient_document_organization"
            columns: ["specification_document_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "fk_ingredient_supplier_organization"
            columns: ["supplier_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "ingredients_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ingredients_specification_document_id_fkey"
            columns: ["specification_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ingredients_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      inspector_access_grants: {
        Row: {
          created_at: string
          evidence_scopes: string[]
          granted_by: string
          id: string
          inspector_user_id: string
          location_ids: string[]
          organization_id: string
          reason: string | null
          revoked_at: string | null
          valid_from: string
          valid_until: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          evidence_scopes?: string[]
          granted_by: string
          id?: string
          inspector_user_id: string
          location_ids: string[]
          organization_id: string
          reason?: string | null
          revoked_at?: string | null
          valid_from?: string
          valid_until: string
        }
        Update: {
          created_at?: string
          evidence_scopes?: string[]
          granted_by?: string
          id?: string
          inspector_user_id?: string
          location_ids?: string[]
          organization_id?: string
          reason?: string | null
          revoked_at?: string | null
          valid_from?: string
          valid_until?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspector_access_grants_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      inspector_access_invitations: {
        Row: {
          accepted_at: string | null
          access_valid_until: string
          created_at: string
          email: string
          evidence_scopes: string[]
          expires_at: string
          id: string
          invited_by: string
          location_ids: string[]
          organization_id: string
          reason: string | null
          revoked_at: string | null
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          access_valid_until: string
          created_at?: string
          email: string
          evidence_scopes: string[]
          expires_at: string
          id?: string
          invited_by: string
          location_ids?: string[]
          organization_id: string
          reason?: string | null
          revoked_at?: string | null
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          access_valid_until?: string
          created_at?: string
          email?: string
          evidence_scopes?: string[]
          expires_at?: string
          id?: string
          invited_by?: string
          location_ids?: string[]
          organization_id?: string
          reason?: string | null
          revoked_at?: string | null
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspector_access_invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      label_prints: {
        Row: {
          allergens: string[]
          created_at: string
          id: string
          idempotency_key: string | null
          kind: string
          location_id: string | null
          organization_id: string | null
          printed_by: string | null
          product_name: string
          use_by: string | null
        }
        ComputedFields: never
        Insert: {
          allergens?: string[]
          created_at?: string
          id?: string
          idempotency_key?: string | null
          kind: string
          location_id?: string | null
          organization_id?: string | null
          printed_by?: string | null
          product_name: string
          use_by?: string | null
        }
        Update: {
          allergens?: string[]
          created_at?: string
          id?: string
          idempotency_key?: string | null
          kind?: string
          location_id?: string | null
          organization_id?: string | null
          printed_by?: string | null
          product_name?: string
          use_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_label_prints_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "label_prints_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "label_prints_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      legal_holds: {
        Row: {
          active: boolean
          created_at: string
          created_by: string
          id: string
          name: string
          organization_id: string
          reason: string
          released_at: string | null
          released_by: string | null
          scope: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          created_by: string
          id?: string
          name: string
          organization_id: string
          reason: string
          released_at?: string | null
          released_by?: string | null
          scope?: NonNullable<Json>
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          organization_id?: string
          reason?: string
          released_at?: string | null
          released_by?: string | null
          scope?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "legal_holds_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          address: NonNullable<Json>
          business_state: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          organization_id: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: NonNullable<Json>
          business_state?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          organization_id: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          address?: NonNullable<Json>
          business_state?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_outbox: {
        Row: {
          attempts: number
          channel: string
          created_at: string
          id: string
          idempotency_key: string
          last_error: string | null
          next_attempt_at: string
          organization_id: string
          payload: NonNullable<Json>
          processing_at: string | null
          recipient_id: string
          sent_at: string | null
          status: string
          template: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          channel: string
          created_at?: string
          id?: string
          idempotency_key: string
          last_error?: string | null
          next_attempt_at?: string
          organization_id: string
          payload: NonNullable<Json>
          processing_at?: string | null
          recipient_id: string
          sent_at?: string | null
          status?: string
          template: string
        }
        Update: {
          attempts?: number
          channel?: string
          created_at?: string
          id?: string
          idempotency_key?: string
          last_error?: string | null
          next_attempt_at?: string
          organization_id?: string
          payload?: NonNullable<Json>
          processing_at?: string | null
          recipient_id?: string
          sent_at?: string | null
          status?: string
          template?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_outbox_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          critical_only: boolean
          email_enabled: boolean
          expiry_alerts_enabled: boolean
          issue_alerts_enabled: boolean
          organization_id: string
          push_enabled: boolean
          start_of_day_enabled: boolean
          start_of_day_local_time: string
          updated_at: string
          user_id: string
          weekly_digest: boolean
        }
        ComputedFields: never
        Insert: {
          critical_only?: boolean
          email_enabled?: boolean
          expiry_alerts_enabled?: boolean
          issue_alerts_enabled?: boolean
          organization_id: string
          push_enabled?: boolean
          start_of_day_enabled?: boolean
          start_of_day_local_time?: string
          updated_at?: string
          user_id: string
          weekly_digest?: boolean
        }
        Update: {
          critical_only?: boolean
          email_enabled?: boolean
          expiry_alerts_enabled?: boolean
          issue_alerts_enabled?: boolean
          organization_id?: string
          push_enabled?: boolean
          start_of_day_enabled?: boolean
          start_of_day_local_time?: string
          updated_at?: string
          user_id?: string
          weekly_digest?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "fk_notification_preference_membership"
            columns: ["organization_id", "user_id"]
            isOneToOne: false
            referencedRelation: "organization_memberships"
            referencedColumns: ["organization_id", "user_id"]
          },
          {
            foreignKeyName: "notification_preferences_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      oil_tests: {
        Row: {
          changed: boolean | null
          created_at: string
          fryer: string
          id: string
          idempotency_key: string | null
          location_id: string | null
          notes: string | null
          organization_id: string | null
          status: string
          temperature_c: number | null
          tested_at: string
          tpm_percent: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          changed?: boolean | null
          created_at?: string
          fryer: string
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          notes?: string | null
          organization_id?: string | null
          status?: string
          temperature_c?: number | null
          tested_at?: string
          tpm_percent?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          changed?: boolean | null
          created_at?: string
          fryer?: string
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          notes?: string | null
          organization_id?: string | null
          status?: string
          temperature_c?: number | null
          tested_at?: string
          tpm_percent?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_oil_tests_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "oil_tests_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oil_tests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      omniqora_ai_runs: {
        Row: {
          completed_at: string | null
          created_at: string
          omniqora_run_id: string
          organization_id: string
          request_kind: string
          requested_by: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          omniqora_run_id: string
          organization_id: string
          request_kind: string
          requested_by: string
          status?: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          omniqora_run_id?: string
          organization_id?: string
          request_kind?: string
          requested_by?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "omniqora_ai_runs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      omniqora_connections: {
        Row: {
          control_plane_url: string | null
          country_code: string
          created_at: string
          encrypted_control_plane_key: string | null
          entitlement_snapshot: NonNullable<Json>
          intelligence_url: string | null
          last_error: string | null
          last_synced_at: string | null
          mode: string
          omniqora_tenant_id: string
          organization_id: string
          snapshot_generated_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          control_plane_url?: string | null
          country_code: string
          created_at?: string
          encrypted_control_plane_key?: string | null
          entitlement_snapshot?: NonNullable<Json>
          intelligence_url?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          mode: string
          omniqora_tenant_id: string
          organization_id: string
          snapshot_generated_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          control_plane_url?: string | null
          country_code?: string
          created_at?: string
          encrypted_control_plane_key?: string | null
          entitlement_snapshot?: NonNullable<Json>
          intelligence_url?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          mode?: string
          omniqora_tenant_id?: string
          organization_id?: string
          snapshot_generated_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "omniqora_connections_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      omniqora_entity_links: {
        Row: {
          entity_type: string
          external_id: string
          local_id: string | null
          metadata: NonNullable<Json>
          organization_id: string
          source_product: string
          source_revision: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          entity_type: string
          external_id: string
          local_id?: string | null
          metadata?: NonNullable<Json>
          organization_id: string
          source_product: string
          source_revision?: number
          updated_at?: string
        }
        Update: {
          entity_type?: string
          external_id?: string
          local_id?: string | null
          metadata?: NonNullable<Json>
          organization_id?: string
          source_product?: string
          source_revision?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "omniqora_entity_links_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      omniqora_location_links: {
        Row: {
          created_at: string
          haccora_location_id: string
          omniqora_location_id: string
          omniqora_tenant_id: string
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          haccora_location_id: string
          omniqora_location_id: string
          omniqora_tenant_id: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          haccora_location_id?: string
          omniqora_location_id?: string
          omniqora_tenant_id?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "omniqora_location_links_haccora_location_id_fkey"
            columns: ["haccora_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "omniqora_location_links_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      omniqora_projection_inbox: {
        Row: {
          applied_at: string | null
          created_at: string
          entity_type: string
          external_id: string
          id: string
          operation: string
          organization_id: string
          payload: NonNullable<Json>
          reviewed_at: string | null
          source_event_id: string
          source_product: string
          source_revision: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          created_at?: string
          entity_type: string
          external_id: string
          id?: string
          operation: string
          organization_id: string
          payload?: NonNullable<Json>
          reviewed_at?: string | null
          source_event_id: string
          source_product: string
          source_revision?: number
          status?: string
          updated_at?: string
        }
        Update: {
          applied_at?: string | null
          created_at?: string
          entity_type?: string
          external_id?: string
          id?: string
          operation?: string
          organization_id?: string
          payload?: NonNullable<Json>
          reviewed_at?: string | null
          source_event_id?: string
          source_product?: string
          source_revision?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "omniqora_projection_inbox_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_invitations: {
        Row: {
          accepted_at: string | null
          created_at: string
          default_location_id: string | null
          email: string
          expires_at: string
          id: string
          invited_by: string
          organization_id: string
          revoked_at: string | null
          role: Database["public"]["Enums"]["app_role"]
          role_profile_id: string | null
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          default_location_id?: string | null
          email: string
          expires_at: string
          id?: string
          invited_by: string
          organization_id: string
          revoked_at?: string | null
          role: Database["public"]["Enums"]["app_role"]
          role_profile_id?: string | null
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          default_location_id?: string | null
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          organization_id?: string
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          role_profile_id?: string | null
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitation_role_profile_org"
            columns: ["role_profile_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "organization_roles"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "organization_invitations_default_location_tenant_fk"
            columns: ["default_location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "organization_invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_memberships: {
        Row: {
          accepted_at: string | null
          created_at: string
          default_location_id: string | null
          id: string
          invited_by: string | null
          organization_id: string
          role: Database["public"]["Enums"]["app_role"]
          role_profile_id: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          default_location_id?: string | null
          id?: string
          invited_by?: string | null
          organization_id: string
          role: Database["public"]["Enums"]["app_role"]
          role_profile_id?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          default_location_id?: string | null
          id?: string
          invited_by?: string | null
          organization_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          role_profile_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_membership_location_organization"
            columns: ["default_location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "membership_role_profile_org"
            columns: ["role_profile_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "organization_roles"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "organization_memberships_default_location_id_fkey"
            columns: ["default_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_memberships_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_roles: {
        Row: {
          action_permissions: string[]
          active: boolean
          base_role: Database["public"]["Enums"]["app_role"]
          created_at: string
          created_by: string
          id: string
          name: string
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_permissions?: string[]
          active?: boolean
          base_role: Database["public"]["Enums"]["app_role"]
          created_at?: string
          created_by?: string
          id?: string
          name: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          action_permissions?: string[]
          active?: boolean
          base_role?: Database["public"]["Enums"]["app_role"]
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_roles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          access_approval_type: string | null
          access_approved_at: string | null
          access_approved_by: string | null
          archived_at: string | null
          country_code: string
          created_at: string
          created_by: string | null
          enabled_modules: string[]
          frozen_at: string | null
          frozen_by: string | null
          id: string
          name: string
          service_status: string
          service_status_reason: string | null
          slug: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_approval_type?: string | null
          access_approved_at?: string | null
          access_approved_by?: string | null
          archived_at?: string | null
          country_code?: string
          created_at?: string
          created_by?: string | null
          enabled_modules?: string[]
          frozen_at?: string | null
          frozen_by?: string | null
          id?: string
          name: string
          service_status?: string
          service_status_reason?: string | null
          slug: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          access_approval_type?: string | null
          access_approved_at?: string | null
          access_approved_by?: string | null
          archived_at?: string | null
          country_code?: string
          created_at?: string
          created_by?: string | null
          enabled_modules?: string[]
          frozen_at?: string | null
          frozen_by?: string | null
          id?: string
          name?: string
          service_status?: string
          service_status_reason?: string | null
          slug?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      pest_sightings: {
        Row: {
          action_taken: string | null
          contractor: string | null
          created_at: string
          id: string
          idempotency_key: string | null
          kind: string
          location: string | null
          location_id: string | null
          observed_at: string
          organization_id: string | null
          photo_url: string | null
          resolved_at: string | null
          severity: string
          species: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_taken?: string | null
          contractor?: string | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          kind?: string
          location?: string | null
          location_id?: string | null
          observed_at?: string
          organization_id?: string | null
          photo_url?: string | null
          resolved_at?: string | null
          severity?: string
          species?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          action_taken?: string | null
          contractor?: string | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          kind?: string
          location?: string | null
          location_id?: string | null
          observed_at?: string
          organization_id?: string | null
          photo_url?: string | null
          resolved_at?: string | null
          severity?: string
          species?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_pest_sightings_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "pest_sightings_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pest_sightings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_audit_events: {
        Row: {
          actor_id: string
          event_type: string
          id: string
          metadata: NonNullable<Json>
          occurred_at: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          event_type: string
          id?: string
          metadata?: NonNullable<Json>
          occurred_at?: string
        }
        Update: {
          actor_id?: string
          event_type?: string
          id?: string
          metadata?: NonNullable<Json>
          occurred_at?: string
        }
        Relationships: []
      }
      platform_credit_control_cases: {
        Row: {
          access_restricted_at: string | null
          created_at: string
          grace_ends_at: string | null
          id: string
          internal_note: string | null
          last_contacted_at: string | null
          last_notified_stage: string | null
          next_action_at: string | null
          organization_id: string
          payment_failed_at: string | null
          resolved_at: string | null
          status: string
          subscription_status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_restricted_at?: string | null
          created_at?: string
          grace_ends_at?: string | null
          id?: string
          internal_note?: string | null
          last_contacted_at?: string | null
          last_notified_stage?: string | null
          next_action_at?: string | null
          organization_id: string
          payment_failed_at?: string | null
          resolved_at?: string | null
          status?: string
          subscription_status: string
          updated_at?: string
        }
        Update: {
          access_restricted_at?: string | null
          created_at?: string
          grace_ends_at?: string | null
          id?: string
          internal_note?: string | null
          last_contacted_at?: string | null
          last_notified_stage?: string | null
          next_action_at?: string | null
          organization_id?: string
          payment_failed_at?: string | null
          resolved_at?: string | null
          status?: string
          subscription_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_credit_control_cases_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_operators: {
        Row: {
          created_at: string
          created_by: string | null
          display_name: string
          role: Database["public"]["Enums"]["platform_operator_role"]
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          display_name: string
          role: Database["public"]["Enums"]["platform_operator_role"]
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          display_name?: string
          role?: Database["public"]["Enums"]["platform_operator_role"]
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      platform_plan_catalog: {
        Row: {
          active: boolean
          code: string
          created_at: string
          custom_roles_limit: number
          display_order: number
          enabled_modules: string[]
          included_seats: number
          max_locations: number
          monthly_price_pence: number | null
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          custom_roles_limit?: number
          display_order?: number
          enabled_modules?: string[]
          included_seats: number
          max_locations: number
          monthly_price_pence?: number | null
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          custom_roles_limit?: number
          display_order?: number
          enabled_modules?: string[]
          included_seats?: number
          max_locations?: number
          monthly_price_pence?: number | null
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      platform_tenant_setups: {
        Row: {
          address_line: string
          business_name: string
          created_at: string
          created_by: string
          id: string
          intended_plan: string
          launched_at: string | null
          location_name: string
          organization_id: string | null
          owner_email: string
          postcode: string
          requested_addons: string[]
          revision: number
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address_line: string
          business_name: string
          created_at?: string
          created_by: string
          id?: string
          intended_plan: string
          launched_at?: string | null
          location_name: string
          organization_id?: string | null
          owner_email: string
          postcode: string
          requested_addons?: string[]
          revision?: number
          slug: string
          updated_at?: string
        }
        Update: {
          address_line?: string
          business_name?: string
          created_at?: string
          created_by?: string
          id?: string
          intended_plan?: string
          launched_at?: string | null
          location_name?: string
          organization_id?: string | null
          owner_email?: string
          postcode?: string
          requested_addons?: string[]
          revision?: number
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_tenant_setups_intended_plan_fkey"
            columns: ["intended_plan"]
            isOneToOne: false
            referencedRelation: "platform_plan_catalog"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "platform_tenant_setups_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ppds_label_versions: {
        Row: {
          allergens: string[]
          generated_at: string
          generated_by: string
          id: string
          ingredient_statement: string
          location_id: string
          organization_id: string
          product_name: string
          recipe_id: string | null
          source_snapshot: NonNullable<Json>
          version: number
        }
        ComputedFields: never
        Insert: {
          allergens?: string[]
          generated_at?: string
          generated_by?: string
          id?: string
          ingredient_statement: string
          location_id: string
          organization_id: string
          product_name: string
          recipe_id?: string | null
          source_snapshot: NonNullable<Json>
          version?: number
        }
        Update: {
          allergens?: string[]
          generated_at?: string
          generated_by?: string
          id?: string
          ingredient_statement?: string
          location_id?: string
          organization_id?: string
          product_name?: string
          recipe_id?: string | null
          source_snapshot?: NonNullable<Json>
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "ppds_label_versions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ppds_label_versions_organization_id_location_id_fkey"
            columns: ["organization_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "ppds_label_versions_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      privacy_requests: {
        Row: {
          assigned_to: string | null
          completed_at: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_notes: string | null
          details: string | null
          due_at: string
          export_storage_path: string | null
          id: string
          organization_id: string
          request_type: string
          requested_by: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_notes?: string | null
          details?: string | null
          due_at?: string
          export_storage_path?: string | null
          id?: string
          organization_id: string
          request_type: string
          requested_by: string
          status?: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_notes?: string | null
          details?: string | null
          due_at?: string
          export_storage_path?: string | null
          id?: string
          organization_id?: string
          request_type?: string
          requested_by?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "privacy_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          business_state: string | null
          created_at: string
          current_location_id: string | null
          current_organization_id: string | null
          deactivated_at: string | null
          email_alerts: boolean
          full_name: string | null
          id: string
          language: string
          location: string | null
          location_count: number | null
          onboarded_at: string | null
          push_alerts: boolean
          restaurant_name: string | null
          team_size: string | null
          updated_at: string
          vat_id: string | null
          vertical: string | null
          weekly_digest: boolean
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          business_state?: string | null
          created_at?: string
          current_location_id?: string | null
          current_organization_id?: string | null
          deactivated_at?: string | null
          email_alerts?: boolean
          full_name?: string | null
          id: string
          language?: string
          location?: string | null
          location_count?: number | null
          onboarded_at?: string | null
          push_alerts?: boolean
          restaurant_name?: string | null
          team_size?: string | null
          updated_at?: string
          vat_id?: string | null
          vertical?: string | null
          weekly_digest?: boolean
        }
        Update: {
          avatar_url?: string | null
          business_state?: string | null
          created_at?: string
          current_location_id?: string | null
          current_organization_id?: string | null
          deactivated_at?: string | null
          email_alerts?: boolean
          full_name?: string | null
          id?: string
          language?: string
          location?: string | null
          location_count?: number | null
          onboarded_at?: string | null
          push_alerts?: boolean
          restaurant_name?: string | null
          team_size?: string | null
          updated_at?: string
          vat_id?: string | null
          vertical?: string | null
          weekly_digest?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "fk_profile_location_organization"
            columns: ["current_location_id", "current_organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "profiles_current_location_id_fkey"
            columns: ["current_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_current_organization_id_fkey"
            columns: ["current_organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_draft_requests: {
        Row: {
          actor_id: string
          created_at: string
          location_id: string
          order_id: string
          organization_id: string
          payload: NonNullable<Json>
          request_id: string
          supplier_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          location_id: string
          order_id: string
          organization_id: string
          payload: NonNullable<Json>
          request_id: string
          supplier_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          location_id?: string
          order_id?: string
          organization_id?: string
          payload?: NonNullable<Json>
          request_id?: string
          supplier_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_draft_requests_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_draft_requests_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_order_lines: {
        Row: {
          created_at: string
          description: string
          id: string
          ingredient_id: string | null
          organization_id: string
          purchase_order_id: string
          quantity: number
          unit: string
          unit_price_eur: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          ingredient_id?: string | null
          organization_id?: string
          purchase_order_id: string
          quantity: number
          unit: string
          unit_price_eur?: number
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          ingredient_id?: string | null
          organization_id?: string
          purchase_order_id?: string
          quantity?: number
          unit?: string
          unit_price_eur?: number
        }
        Relationships: [
          {
            foreignKeyName: "fk_po_line_ingredient_organization"
            columns: ["ingredient_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "fk_po_line_order_organization"
            columns: ["purchase_order_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "purchase_order_lines_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_lines_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_lines_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_order_receipt_links: {
        Row: {
          id: string
          linked_at: string
          linked_by: string
          location_id: string
          organization_id: string
          purchase_order_id: string
          receipt_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          linked_at?: string
          linked_by: string
          location_id: string
          organization_id: string
          purchase_order_id: string
          receipt_id: string
        }
        Update: {
          id?: string
          linked_at?: string
          linked_by?: string
          location_id?: string
          organization_id?: string
          purchase_order_id?: string
          receipt_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_receipt_links_location_id_organization_id_fkey"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "purchase_order_receipt_links_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_receipt_links_purchase_order_id_organizatio_fkey"
            columns: ["purchase_order_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "purchase_order_receipt_links_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: true
            referencedRelation: "goods_in_logs"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          created_at: string
          created_by: string | null
          expected_date: string | null
          id: string
          idempotency_key: string | null
          line_count: number
          location_id: string | null
          notes: string | null
          organization_id: string | null
          po_number: string
          status: string
          supplier: string
          total_eur: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expected_date?: string | null
          id?: string
          idempotency_key?: string | null
          line_count?: number
          location_id?: string | null
          notes?: string | null
          organization_id?: string | null
          po_number: string
          status?: string
          supplier: string
          total_eur?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expected_date?: string | null
          id?: string
          idempotency_key?: string | null
          line_count?: number
          location_id?: string | null
          notes?: string | null
          organization_id?: string | null
          po_number?: string
          status?: string
          supplier?: string
          total_eur?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_purchase_orders_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "purchase_orders_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limit_buckets: {
        Row: {
          bucket_key: string
          request_count: number
          updated_at: string
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          bucket_key: string
          request_count?: number
          updated_at?: string
          window_started_at?: string
        }
        Update: {
          bucket_key?: string
          request_count?: number
          updated_at?: string
          window_started_at?: string
        }
        Relationships: []
      }
      recall_drills: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string
          id: string
          location_id: string | null
          lot_code: string
          organization_id: string
          result: NonNullable<Json>
          signed_off_by: string | null
          started_at: string | null
          status: string
          target_minutes: number
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string
          id?: string
          location_id?: string | null
          lot_code: string
          organization_id?: string
          result?: NonNullable<Json>
          signed_off_by?: string | null
          started_at?: string | null
          status?: string
          target_minutes?: number
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string
          id?: string
          location_id?: string | null
          lot_code?: string
          organization_id?: string
          result?: NonNullable<Json>
          signed_off_by?: string | null
          started_at?: string | null
          status?: string
          target_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "recall_drills_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_drills_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      recall_status_events: {
        Row: {
          decided_at: string
          decided_by: string
          decision_note: string
          id: string
          location_id: string
          next_status: string
          organization_id: string
          previous_status: string
          recall_id: string
        }
        ComputedFields: never
        Insert: {
          decided_at?: string
          decided_by: string
          decision_note: string
          id?: string
          location_id: string
          next_status: string
          organization_id: string
          previous_status: string
          recall_id: string
        }
        Update: {
          decided_at?: string
          decided_by?: string
          decision_note?: string
          id?: string
          location_id?: string
          next_status?: string
          organization_id?: string
          previous_status?: string
          recall_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recall_status_events_location_org_fk"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "recall_status_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_status_events_recall_id_fkey"
            columns: ["recall_id"]
            isOneToOne: false
            referencedRelation: "recalls"
            referencedColumns: ["id"]
          },
        ]
      }
      recalls: {
        Row: {
          batch: string | null
          created_at: string
          id: string
          idempotency_key: string | null
          initiated_at: string
          initiated_by: string | null
          location_id: string | null
          organization_id: string | null
          product: string
          reason: string
          severity: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch?: string | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          initiated_at?: string
          initiated_by?: string | null
          location_id?: string | null
          organization_id?: string | null
          product: string
          reason: string
          severity?: string
          status?: string
          updated_at?: string
        }
        Update: {
          batch?: string | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          initiated_at?: string
          initiated_by?: string | null
          location_id?: string | null
          organization_id?: string | null
          product?: string
          reason?: string
          severity?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_recalls_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "recalls_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recalls_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      recipe_ingredients: {
        Row: {
          ingredient_id: string
          organization_id: string
          quantity: number
          recipe_id: string
          unit: string
        }
        ComputedFields: never
        Insert: {
          ingredient_id: string
          organization_id?: string
          quantity: number
          recipe_id: string
          unit: string
        }
        Update: {
          ingredient_id?: string
          organization_id?: string
          quantity?: number
          recipe_id?: string
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_recipe_ingredient_item_organization"
            columns: ["ingredient_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "fk_recipe_ingredient_recipe_organization"
            columns: ["recipe_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "recipe_ingredients_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_ingredients_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_ingredients_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      recipes: {
        Row: {
          allergens: string[]
          category: string | null
          cost_eur: number
          cost_gbp: number | null
          created_at: string
          created_by: string | null
          flagged: boolean
          id: string
          idempotency_key: string | null
          location_id: string | null
          name: string
          notes: string | null
          organization_id: string | null
          price_eur: number
          price_gbp: number | null
          source_currency: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allergens?: string[]
          category?: string | null
          cost_eur?: number
          cost_gbp?: number | null
          created_at?: string
          created_by?: string | null
          flagged?: boolean
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          name: string
          notes?: string | null
          organization_id?: string | null
          price_eur?: number
          price_gbp?: number | null
          source_currency?: string | null
          updated_at?: string
        }
        Update: {
          allergens?: string[]
          category?: string | null
          cost_eur?: number
          cost_gbp?: number | null
          created_at?: string
          created_by?: string | null
          flagged?: boolean
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          name?: string
          notes?: string | null
          organization_id?: string | null
          price_eur?: number
          price_gbp?: number | null
          source_currency?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_recipes_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "recipes_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      regulatory_content_versions: {
        Row: {
          content: NonNullable<Json>
          content_hash: string | null
          created_at: string
          effective_from: string | null
          effective_until: string | null
          id: string
          jurisdiction: string
          organization_id: string | null
          review_statement: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          source_url: string
          status: string
          topic: string
          version: number
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          content_hash?: never
          created_at?: string
          effective_from?: string | null
          effective_until?: string | null
          id?: string
          jurisdiction: string
          organization_id?: string | null
          review_statement?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_url: string
          status?: string
          topic: string
          version: number
        }
        Update: {
          content?: NonNullable<Json>
          content_hash?: never
          created_at?: string
          effective_from?: string | null
          effective_until?: string | null
          id?: string
          jurisdiction?: string
          organization_id?: string | null
          review_statement?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_url?: string
          status?: string
          topic?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "regulatory_content_versions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      responsibility_assignments: {
        Row: {
          control_area: string
          created_at: string
          created_by: string
          escalation_contact: string | null
          evidence_document_id: string | null
          id: string
          location_id: string
          next_review_at: string | null
          notes: string | null
          organization_id: string
          party_name: string | null
          responsible_party: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          control_area: string
          created_at?: string
          created_by?: string
          escalation_contact?: string | null
          evidence_document_id?: string | null
          id?: string
          location_id: string
          next_review_at?: string | null
          notes?: string | null
          organization_id: string
          party_name?: string | null
          responsible_party: string
          updated_at?: string
        }
        Update: {
          control_area?: string
          created_at?: string
          created_by?: string
          escalation_contact?: string | null
          evidence_document_id?: string | null
          id?: string
          location_id?: string
          next_review_at?: string | null
          notes?: string | null
          organization_id?: string
          party_name?: string | null
          responsible_party?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "responsibility_assignments_evidence_document_id_fkey"
            columns: ["evidence_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "responsibility_assignments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "responsibility_assignments_organization_id_location_id_fkey"
            columns: ["organization_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      retention_policies: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          data_class: string
          deletion_mode: string
          id: string
          organization_id: string
          retain_days: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          data_class: string
          deletion_mode?: string
          id?: string
          organization_id: string
          retain_days: number
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          data_class?: string
          deletion_mode?: string
          id?: string
          organization_id?: string
          retain_days?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "retention_policies_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      safe_method_templates: {
        Row: {
          category: string
          id: string
          official_source_url: string
          prompts: NonNullable<Json>
          published_at: string
          summary: string
          title: string
          version: string
        }
        ComputedFields: never
        Insert: {
          category: string
          id: string
          official_source_url: string
          prompts?: NonNullable<Json>
          published_at?: string
          summary: string
          title: string
          version: string
        }
        Update: {
          category?: string
          id?: string
          official_source_url?: string
          prompts?: NonNullable<Json>
          published_at?: string
          summary?: string
          title?: string
          version?: string
        }
        Relationships: []
      }
      security_events: {
        Row: {
          actor_id: string | null
          created_at: string
          event_type: string
          id: string
          ip_hash: string | null
          location_id: string | null
          metadata: NonNullable<Json>
          occurred_at: string
          organization_id: string
          severity: string
          source: string
          user_agent_hash: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          ip_hash?: string | null
          location_id?: string | null
          metadata?: NonNullable<Json>
          occurred_at?: string
          organization_id: string
          severity?: string
          source?: string
          user_agent_hash?: string | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          ip_hash?: string | null
          location_id?: string | null
          metadata?: NonNullable<Json>
          occurred_at?: string
          organization_id?: string
          severity?: string
          source?: string
          user_agent_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "security_events_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "security_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sensor_devices: {
        Row: {
          created_at: string
          created_by: string
          external_device_id: string
          id: string
          is_active: boolean
          last_seen_at: string | null
          location_id: string | null
          name: string
          organization_id: string
          secret_hash: string
          target_max: number
          target_min: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          external_device_id: string
          id?: string
          is_active?: boolean
          last_seen_at?: string | null
          location_id?: string | null
          name: string
          organization_id: string
          secret_hash: string
          target_max: number
          target_min: number
        }
        Update: {
          created_at?: string
          created_by?: string
          external_device_id?: string
          id?: string
          is_active?: boolean
          last_seen_at?: string | null
          location_id?: string | null
          name?: string
          organization_id?: string
          secret_hash?: string
          target_max?: number
          target_min?: number
        }
        Relationships: [
          {
            foreignKeyName: "fk_sensor_device_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "sensor_devices_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sensor_devices_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sensor_health_snapshots: {
        Row: {
          assessed_at: string
          device_id: string
          health: string
          id: string
          last_seen_at: string | null
          location_id: string | null
          missing_minutes: number
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          assessed_at?: string
          device_id: string
          health: string
          id?: string
          last_seen_at?: string | null
          location_id?: string | null
          missing_minutes?: number
          organization_id: string
        }
        Update: {
          assessed_at?: string
          device_id?: string
          health?: string
          id?: string
          last_seen_at?: string | null
          location_id?: string | null
          missing_minutes?: number
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sensor_health_snapshots_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "sensor_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sensor_health_snapshots_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sensor_health_snapshots_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sensor_readings: {
        Row: {
          captured_at: string
          device_id: string
          external_event_id: string
          id: string
          location_id: string | null
          organization_id: string
          raw_payload: NonNullable<Json>
          reading: number
          received_at: string
          unit: string
        }
        ComputedFields: never
        Insert: {
          captured_at: string
          device_id: string
          external_event_id: string
          id?: string
          location_id?: string | null
          organization_id: string
          raw_payload?: NonNullable<Json>
          reading: number
          received_at?: string
          unit?: string
        }
        Update: {
          captured_at?: string
          device_id?: string
          external_event_id?: string
          id?: string
          location_id?: string | null
          organization_id?: string
          raw_payload?: NonNullable<Json>
          reading?: number
          received_at?: string
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_sensor_reading_device_organization"
            columns: ["device_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "sensor_devices"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "fk_sensor_reading_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "sensor_readings_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "sensor_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sensor_readings_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sensor_readings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      service_job_heartbeats: {
        Row: {
          job_name: string
          last_duration_ms: number | null
          last_failed_at: string | null
          last_result: NonNullable<Json>
          last_started_at: string
          last_status: string
          last_succeeded_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          job_name: string
          last_duration_ms?: number | null
          last_failed_at?: string | null
          last_result?: NonNullable<Json>
          last_started_at: string
          last_status: string
          last_succeeded_at?: string | null
          updated_at?: string
        }
        Update: {
          job_name?: string
          last_duration_ms?: number | null
          last_failed_at?: string | null
          last_result?: NonNullable<Json>
          last_started_at?: string
          last_status?: string
          last_succeeded_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      shifts: {
        Row: {
          created_at: string
          created_by: string | null
          end_time: string
          id: string
          idempotency_key: string | null
          location_id: string | null
          notes: string | null
          organization_id: string | null
          role_label: string | null
          shift_date: string
          staff_id: string | null
          staff_name: string
          start_time: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          end_time: string
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          notes?: string | null
          organization_id?: string | null
          role_label?: string | null
          shift_date: string
          staff_id?: string | null
          staff_name: string
          start_time: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          end_time?: string
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          notes?: string | null
          organization_id?: string | null
          role_label?: string | null
          shift_date?: string
          staff_id?: string | null
          staff_name?: string
          start_time?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_shifts_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "shifts_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shifts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      site_compliance_profiles: {
        Row: {
          approved_content_version: string | null
          business_type: string
          created_at: string
          jurisdiction: string
          local_authority_name: string | null
          location_id: string
          organization_id: string
          registration_confirmed_at: string | null
          registration_reference: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          serves_ppds: boolean
          serves_vulnerable_groups: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_content_version?: string | null
          business_type?: string
          created_at?: string
          jurisdiction: string
          local_authority_name?: string | null
          location_id: string
          organization_id: string
          registration_confirmed_at?: string | null
          registration_reference?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          serves_ppds?: boolean
          serves_vulnerable_groups?: boolean
          updated_at?: string
        }
        Update: {
          approved_content_version?: string | null
          business_type?: string
          created_at?: string
          jurisdiction?: string
          local_authority_name?: string | null
          location_id?: string
          organization_id?: string
          registration_confirmed_at?: string | null
          registration_reference?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          serves_ppds?: boolean
          serves_vulnerable_groups?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_compliance_profiles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "site_compliance_profiles_organization_id_location_id_fkey"
            columns: ["organization_id", "location_id"]
            isOneToOne: true
            referencedRelation: "locations"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      site_safe_method_review_events: {
        Row: {
          actor_id: string | null
          current_state: NonNullable<Json>
          event_action: string
          id: string
          location_id: string
          organization_id: string
          previous_state: Json | null
          recorded_at: string
          template_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          current_state: NonNullable<Json>
          event_action: string
          id?: string
          location_id: string
          organization_id: string
          previous_state?: Json | null
          recorded_at?: string
          template_id: string
        }
        Update: {
          actor_id?: string | null
          current_state?: NonNullable<Json>
          event_action?: string
          id?: string
          location_id?: string
          organization_id?: string
          previous_state?: Json | null
          recorded_at?: string
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_safe_method_review_events_organization_id_location_id_fkey"
            columns: ["organization_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "site_safe_method_review_events_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "safe_method_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      site_safe_methods: {
        Row: {
          adopted_at: string | null
          adopted_by: string | null
          controls: NonNullable<Json>
          created_at: string
          id: string
          location_id: string
          organization_id: string
          review_due_at: string | null
          status: string
          template_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adopted_at?: string | null
          adopted_by?: string | null
          controls?: NonNullable<Json>
          created_at?: string
          id?: string
          location_id: string
          organization_id: string
          review_due_at?: string | null
          status?: string
          template_id: string
          updated_at?: string
        }
        Update: {
          adopted_at?: string | null
          adopted_by?: string | null
          controls?: NonNullable<Json>
          created_at?: string
          id?: string
          location_id?: string
          organization_id?: string
          review_due_at?: string | null
          status?: string
          template_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_safe_methods_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "site_safe_methods_organization_id_location_id_fkey"
            columns: ["organization_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "site_safe_methods_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "safe_method_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_induction_assignments: {
        Row: {
          acknowledged_at: string | null
          acknowledgement_version: string
          assigned_by: string
          created_at: string
          due_at: string | null
          id: string
          instructions: string | null
          location_id: string | null
          organization_id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          acknowledgement_version?: string
          assigned_by: string
          created_at?: string
          due_at?: string | null
          id?: string
          instructions?: string | null
          location_id?: string | null
          organization_id: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          acknowledged_at?: string | null
          acknowledgement_version?: string
          assigned_by?: string
          created_at?: string
          due_at?: string | null
          id?: string
          instructions?: string | null
          location_id?: string | null
          organization_id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_induction_assignments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_induction_location_org_fk"
            columns: ["organization_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "staff_induction_member_fk"
            columns: ["organization_id", "user_id"]
            isOneToOne: false
            referencedRelation: "organization_memberships"
            referencedColumns: ["organization_id", "user_id"]
          },
        ]
      }
      stock_items: {
        Row: {
          category: string | null
          created_at: string
          created_by: string | null
          id: string
          idempotency_key: string | null
          last_stock_receipt_id: string | null
          last_stock_waste_id: string | null
          location_id: string | null
          name: string
          organization_id: string | null
          par: number
          qty: number
          supplier: string | null
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          idempotency_key?: string | null
          last_stock_receipt_id?: string | null
          last_stock_waste_id?: string | null
          location_id?: string | null
          name: string
          organization_id?: string | null
          par?: number
          qty?: number
          supplier?: string | null
          unit?: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          idempotency_key?: string | null
          last_stock_receipt_id?: string | null
          last_stock_waste_id?: string | null
          location_id?: string | null
          name?: string
          organization_id?: string | null
          par?: number
          qty?: number
          supplier?: string | null
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_stock_items_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "stock_items_last_stock_receipt_id_fkey"
            columns: ["last_stock_receipt_id"]
            isOneToOne: false
            referencedRelation: "goods_in_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_items_last_stock_waste_id_fkey"
            columns: ["last_stock_waste_id"]
            isOneToOne: false
            referencedRelation: "waste_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_items_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_items_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          balance_after: number | null
          balance_before: number | null
          id: string
          idempotency_key: string | null
          location_id: string | null
          movement_type: string
          organization_id: string
          quantity: number
          recorded_at: string
          recorded_by: string
          reference_id: string | null
          reference_table: string | null
          stock_item_id: string
          unit_snapshot: string | null
        }
        ComputedFields: never
        Insert: {
          balance_after?: number | null
          balance_before?: number | null
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          movement_type: string
          organization_id?: string
          quantity: number
          recorded_at?: string
          recorded_by?: string
          reference_id?: string | null
          reference_table?: string | null
          stock_item_id: string
          unit_snapshot?: string | null
        }
        Update: {
          balance_after?: number | null
          balance_before?: number | null
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          movement_type?: string
          organization_id?: string
          quantity?: number
          recorded_at?: string
          recorded_by?: string
          reference_id?: string | null
          reference_table?: string | null
          stock_item_id?: string
          unit_snapshot?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_stock_movement_item_organization"
            columns: ["stock_item_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "fk_stock_movement_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "stock_movements_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_stock_item_id_fkey"
            columns: ["stock_item_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_entitlements: {
        Row: {
          effective_from: string
          effective_until: string | null
          enabled: boolean
          entitlement: string
          limit_value: number | null
          organization_id: string
          source: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          effective_from?: string
          effective_until?: string | null
          enabled?: boolean
          entitlement: string
          limit_value?: number | null
          organization_id: string
          source?: string
          updated_at?: string
        }
        Update: {
          effective_from?: string
          effective_until?: string | null
          enabled?: boolean
          entitlement?: string
          limit_value?: number | null
          organization_id?: string
          source?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_entitlements_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          access_restricted_at: string | null
          billing_email: string | null
          cancel_at_period_end: boolean
          contract_mrr_pence: number | null
          currency: string
          current_period_end: string | null
          grace_ends_at: string | null
          last_event_at: string | null
          location_limit: number | null
          organization_id: string
          payment_failed_at: string | null
          plan: string
          price_override_reason: string | null
          provider_customer_id: string | null
          provider_subscription_id: string | null
          seats: number
          status: string
          trial_ends_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_restricted_at?: string | null
          billing_email?: string | null
          cancel_at_period_end?: boolean
          contract_mrr_pence?: number | null
          currency?: string
          current_period_end?: string | null
          grace_ends_at?: string | null
          last_event_at?: string | null
          location_limit?: number | null
          organization_id: string
          payment_failed_at?: string | null
          plan?: string
          price_override_reason?: string | null
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          seats?: number
          status?: string
          trial_ends_at?: string | null
          updated_at?: string
        }
        Update: {
          access_restricted_at?: string | null
          billing_email?: string | null
          cancel_at_period_end?: boolean
          contract_mrr_pence?: number | null
          currency?: string
          current_period_end?: string | null
          grace_ends_at?: string | null
          last_event_at?: string | null
          location_limit?: number | null
          organization_id?: string
          payment_failed_at?: string | null
          plan?: string
          price_override_reason?: string | null
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          seats?: number
          status?: string
          trial_ends_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_order_evidence: {
        Row: {
          actor_id: string
          created_at: string
          id: string
          kind: string
          location_id: string
          order_id: string
          organization_id: string
          pence: number
          reference: string
          supplier_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          id?: string
          kind: string
          location_id: string
          order_id: string
          organization_id: string
          pence: number
          reference: string
          supplier_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          id?: string
          kind?: string
          location_id?: string
          order_id?: string
          organization_id?: string
          pence?: number
          reference?: string
          supplier_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_order_evidence_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_order_evidence_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_order_evidence_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_order_evidence_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          category: string | null
          cert_expires_on: string | null
          contact: string | null
          created_at: string
          created_by: string
          email: string | null
          id: string
          idempotency_key: string | null
          location_id: string | null
          name: string
          note: string | null
          organization_id: string | null
          phone: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          cert_expires_on?: string | null
          contact?: string | null
          created_at?: string
          created_by: string
          email?: string | null
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          name: string
          note?: string | null
          organization_id?: string | null
          phone?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          cert_expires_on?: string | null
          contact?: string | null
          created_at?: string
          created_by?: string
          email?: string | null
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          name?: string
          note?: string | null
          organization_id?: string | null
          phone?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_suppliers_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "suppliers_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "suppliers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      support_case_messages: {
        Row: {
          author_id: string
          author_kind: string
          author_label: string
          body: string
          case_id: string
          created_at: string
          id: string
          is_internal: boolean
        }
        ComputedFields: never
        Insert: {
          author_id: string
          author_kind: string
          author_label: string
          body: string
          case_id: string
          created_at?: string
          id?: string
          is_internal?: boolean
        }
        Update: {
          author_id?: string
          author_kind?: string
          author_label?: string
          body?: string
          case_id?: string
          created_at?: string
          id?: string
          is_internal?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "support_case_messages_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "support_cases"
            referencedColumns: ["id"]
          },
        ]
      }
      support_cases: {
        Row: {
          assigned_operator_id: string | null
          case_number: number
          category: string
          created_at: string
          created_by: string
          first_responded_at: string | null
          id: string
          organization_id: string
          organization_name: string
          priority: string
          reporter_email: string
          resolved_at: string | null
          status: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_operator_id?: string | null
          case_number?: never
          category: string
          created_at?: string
          created_by: string
          first_responded_at?: string | null
          id?: string
          organization_id: string
          organization_name: string
          priority?: string
          reporter_email: string
          resolved_at?: string | null
          status?: string
          subject: string
          updated_at?: string
        }
        Update: {
          assigned_operator_id?: string | null
          case_number?: never
          category?: string
          created_at?: string
          created_by?: string
          first_responded_at?: string | null
          id?: string
          organization_id?: string
          organization_name?: string
          priority?: string
          reporter_email?: string
          resolved_at?: string | null
          status?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_cases_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_conflicts: {
        Row: {
          client_mutation_id: string
          client_payload: NonNullable<Json>
          created_at: string
          entity_id: string | null
          entity_table: string
          id: string
          organization_id: string
          resolution: Json | null
          resolved_at: string | null
          resolved_by: string | null
          server_payload: Json | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_mutation_id: string
          client_payload: NonNullable<Json>
          created_at?: string
          entity_id?: string | null
          entity_table: string
          id?: string
          organization_id: string
          resolution?: Json | null
          resolved_at?: string | null
          resolved_by?: string | null
          server_payload?: Json | null
          status?: string
          user_id: string
        }
        Update: {
          client_mutation_id?: string
          client_payload?: NonNullable<Json>
          created_at?: string
          entity_id?: string | null
          entity_table?: string
          id?: string
          organization_id?: string
          resolution?: Json | null
          resolved_at?: string | null
          resolved_by?: string | null
          server_payload?: Json | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sync_conflicts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      temperature_logs: {
        Row: {
          created_at: string
          id: string
          idempotency_key: string | null
          location: string
          location_id: string | null
          logged_at: string
          note: string | null
          organization_id: string | null
          reading: number
          status: string
          target_max: number | null
          target_min: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          idempotency_key?: string | null
          location: string
          location_id?: string | null
          logged_at?: string
          note?: string | null
          organization_id?: string | null
          reading: number
          status?: string
          target_max?: number | null
          target_min?: number | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          idempotency_key?: string | null
          location?: string
          location_id?: string | null
          logged_at?: string
          note?: string | null
          organization_id?: string | null
          reading?: number
          status?: string
          target_max?: number | null
          target_min?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_temperature_logs_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "temperature_logs_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "temperature_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_admin_events: {
        Row: {
          actor_id: string
          event_type: string
          id: string
          metadata: NonNullable<Json>
          occurred_at: string
          organization_id: string
          target_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          event_type: string
          id?: string
          metadata?: NonNullable<Json>
          occurred_at?: string
          organization_id: string
          target_id?: string | null
        }
        Update: {
          actor_id?: string
          event_type?: string
          id?: string
          metadata?: NonNullable<Json>
          occurred_at?: string
          organization_id?: string
          target_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_admin_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      time_clock: {
        Row: {
          clock_in: string
          clock_out: string | null
          created_at: string
          id: string
          idempotency_key: string | null
          location_id: string | null
          notes: string | null
          organization_id: string | null
          role_label: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          clock_in?: string
          clock_out?: string | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          notes?: string | null
          organization_id?: string | null
          role_label?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          clock_in?: string
          clock_out?: string | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          notes?: string | null
          organization_id?: string | null
          role_label?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_time_clock_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "time_clock_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_clock_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      traceability_batch_events: {
        Row: {
          batch_id: string
          event_type: string
          id: string
          location_id: string
          organization_id: string
          reason: string
          recall_id: string | null
          recorded_at: string
          recorded_by: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          event_type: string
          id?: string
          location_id: string
          organization_id: string
          reason: string
          recall_id?: string | null
          recorded_at?: string
          recorded_by: string
        }
        Update: {
          batch_id?: string
          event_type?: string
          id?: string
          location_id?: string
          organization_id?: string
          reason?: string
          recall_id?: string | null
          recorded_at?: string
          recorded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "traceability_batch_events_batch_id_organization_id_locatio_fkey"
            columns: ["batch_id", "organization_id", "location_id"]
            isOneToOne: false
            referencedRelation: "traceability_batches"
            referencedColumns: ["id", "organization_id", "location_id"]
          },
          {
            foreignKeyName: "traceability_batch_events_recall_id_fkey"
            columns: ["recall_id"]
            isOneToOne: false
            referencedRelation: "recalls"
            referencedColumns: ["id"]
          },
        ]
      }
      traceability_batches: {
        Row: {
          batch_code: string
          captured_at: string
          captured_by: string
          delivery_reference: string
          goods_in_id: string | null
          id: string
          ingredient_id: string
          location_id: string
          organization_id: string
          product_name: string
          quantity: number | null
          received_at: string
          status: string
          supplier_name: string
          unit: string | null
          use_by: string | null
        }
        ComputedFields: never
        Insert: {
          batch_code: string
          captured_at?: string
          captured_by?: string
          delivery_reference: string
          goods_in_id?: string | null
          id?: string
          ingredient_id: string
          location_id: string
          organization_id: string
          product_name: string
          quantity?: number | null
          received_at: string
          status?: string
          supplier_name: string
          unit?: string | null
          use_by?: string | null
        }
        Update: {
          batch_code?: string
          captured_at?: string
          captured_by?: string
          delivery_reference?: string
          goods_in_id?: string | null
          id?: string
          ingredient_id?: string
          location_id?: string
          organization_id?: string
          product_name?: string
          quantity?: number | null
          received_at?: string
          status?: string
          supplier_name?: string
          unit?: string | null
          use_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "traceability_batches_goods_in_id_fkey"
            columns: ["goods_in_id"]
            isOneToOne: false
            referencedRelation: "goods_in_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "traceability_batches_ingredient_id_organization_id_fkey"
            columns: ["ingredient_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "traceability_batches_organization_id_location_id_fkey"
            columns: ["organization_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      traceability_edges: {
        Row: {
          created_at: string
          created_by: string
          evidence: NonNullable<Json>
          from_id: string
          from_type: string
          id: string
          location_id: string | null
          lot_code: string | null
          occurred_at: string
          organization_id: string
          quantity: number | null
          to_id: string
          to_type: string
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          evidence?: NonNullable<Json>
          from_id: string
          from_type: string
          id?: string
          location_id?: string | null
          lot_code?: string | null
          occurred_at?: string
          organization_id?: string
          quantity?: number | null
          to_id: string
          to_type: string
          unit?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          evidence?: NonNullable<Json>
          from_id?: string
          from_type?: string
          id?: string
          location_id?: string | null
          lot_code?: string | null
          occurred_at?: string
          organization_id?: string
          quantity?: number | null
          to_id?: string
          to_type?: string
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "traceability_edges_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "traceability_edges_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      traceability_sale_allocations: {
        Row: {
          attribution: string
          batch_id: string
          captured_at: string
          captured_by: string
          evidence_note: string
          id: string
          item_name: string
          location_id: string
          occurred_at: string
          order_reference: string
          order_source: string
          organization_id: string
          portions: number
        }
        ComputedFields: never
        Insert: {
          attribution?: string
          batch_id: string
          captured_at?: string
          captured_by?: string
          evidence_note: string
          id?: string
          item_name: string
          location_id: string
          occurred_at: string
          order_reference: string
          order_source: string
          organization_id: string
          portions?: number
        }
        Update: {
          attribution?: string
          batch_id?: string
          captured_at?: string
          captured_by?: string
          evidence_note?: string
          id?: string
          item_name?: string
          location_id?: string
          occurred_at?: string
          order_reference?: string
          order_source?: string
          organization_id?: string
          portions?: number
        }
        Relationships: [
          {
            foreignKeyName: "traceability_sale_allocations_batch_id_organization_id_loc_fkey"
            columns: ["batch_id", "organization_id", "location_id"]
            isOneToOne: false
            referencedRelation: "traceability_batches"
            referencedColumns: ["id", "organization_id", "location_id"]
          },
          {
            foreignKeyName: "traceability_sale_allocations_organization_id_location_id_fkey"
            columns: ["organization_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      training_assignments: {
        Row: {
          assigned_at: string
          assigned_by: string
          completed_at: string | null
          course_version_id: string
          due_at: string | null
          id: string
          location_id: string | null
          organization_id: string
          score: number | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assigned_by?: string
          completed_at?: string | null
          course_version_id: string
          due_at?: string | null
          id?: string
          location_id?: string | null
          organization_id?: string
          score?: number | null
          status?: string
          user_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string
          completed_at?: string | null
          course_version_id?: string
          due_at?: string | null
          id?: string
          location_id?: string | null
          organization_id?: string
          score?: number | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_assignments_course_version_id_fkey"
            columns: ["course_version_id"]
            isOneToOne: false
            referencedRelation: "training_course_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_assignments_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_assignments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      training_course_versions: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          content: NonNullable<Json>
          course_key: string
          created_at: string
          created_by: string
          id: string
          organization_id: string
          pass_score: number
          status: string
          title: string
          version: number
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          content: NonNullable<Json>
          course_key: string
          created_at?: string
          created_by?: string
          id?: string
          organization_id?: string
          pass_score?: number
          status?: string
          title: string
          version: number
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          content?: NonNullable<Json>
          course_key?: string
          created_at?: string
          created_by?: string
          id?: string
          organization_id?: string
          pass_score?: number
          status?: string
          title?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "training_course_versions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      training_courses: {
        Row: {
          created_at: string
          id: string
          minutes: number
          modules: number
          organization_id: string | null
          required: boolean
          title_de: string
          title_en: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          minutes?: number
          modules?: number
          organization_id?: string | null
          required?: boolean
          title_de: string
          title_en: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          minutes?: number
          modules?: number
          organization_id?: string | null
          required?: boolean
          title_de?: string
          title_en?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_courses_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      training_records: {
        Row: {
          certificate_reference: string | null
          certificate_valid_to: string | null
          completed_at: string | null
          course_id: string | null
          course_name: string | null
          created_at: string
          id: string
          idempotency_key: string | null
          location_id: string | null
          organization_id: string | null
          progress: number
          provider: string | null
          score: number | null
          updated_at: string
          user_id: string
          verification_note: string | null
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          certificate_reference?: string | null
          certificate_valid_to?: string | null
          completed_at?: string | null
          course_id?: string | null
          course_name?: string | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          organization_id?: string | null
          progress?: number
          provider?: string | null
          score?: number | null
          updated_at?: string
          user_id: string
          verification_note?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          certificate_reference?: string | null
          certificate_valid_to?: string | null
          completed_at?: string | null
          course_id?: string | null
          course_name?: string | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          location_id?: string | null
          organization_id?: string | null
          progress?: number
          provider?: string | null
          score?: number | null
          updated_at?: string
          user_id?: string
          verification_note?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_training_records_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "training_records_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "training_courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_records_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_records_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      training_sandbox_media: {
        Row: {
          byte_count: number
          created_at: string
          id: string
          mime: string
          payload: string
          session_digest: string
          sha256: string
          slot: number
        }
        ComputedFields: never
        Insert: {
          byte_count: number
          created_at?: string
          id: string
          mime: string
          payload: string
          session_digest: string
          sha256: string
          slot: number
        }
        Update: {
          byte_count?: number
          created_at?: string
          id?: string
          mime?: string
          payload?: string
          session_digest?: string
          sha256?: string
          slot?: number
        }
        Relationships: [
          {
            foreignKeyName: "training_sandbox_media_session_digest_fkey"
            columns: ["session_digest"]
            isOneToOne: false
            referencedRelation: "training_sandbox_sessions"
            referencedColumns: ["token_digest"]
          },
        ]
      }
      training_sandbox_sessions: {
        Row: {
          expires_at: string
          generation: string
          revision: number
          state: NonNullable<Json>
          token_digest: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          generation: string
          revision?: number
          state: NonNullable<Json>
          token_digest: string
        }
        Update: {
          expires_at?: string
          generation?: string
          revision?: number
          state?: NonNullable<Json>
          token_digest?: string
        }
        Relationships: []
      }
      training_sandbox_settings: {
        Row: {
          code_digest: string
          enabled: boolean
          generation: string
          singleton: boolean
        }
        ComputedFields: never
        Insert: {
          code_digest: string
          enabled?: boolean
          generation?: string
          singleton?: boolean
        }
        Update: {
          code_digest?: string
          enabled?: boolean
          generation?: string
          singleton?: boolean
        }
        Relationships: []
      }
      trial_tip_preferences: {
        Row: {
          changed_at: string
          enabled: boolean
          organization_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          enabled: boolean
          organization_id: string
          user_id: string
        }
        Update: {
          changed_at?: string
          enabled?: boolean
          organization_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trial_tip_preferences_organization_id_user_id_fkey"
            columns: ["organization_id", "user_id"]
            isOneToOne: true
            referencedRelation: "organization_memberships"
            referencedColumns: ["organization_id", "user_id"]
          },
        ]
      }
      unified_inbox_items: {
        Row: {
          acknowledged_at: string | null
          created_at: string
          due_at: string | null
          id: string
          item_type: string
          location_id: string | null
          organization_id: string
          owner_id: string | null
          resolved_at: string | null
          severity: string
          source_id: string
          source_table: string
          status: string
          summary: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          created_at?: string
          due_at?: string | null
          id?: string
          item_type: string
          location_id?: string | null
          organization_id: string
          owner_id?: string | null
          resolved_at?: string | null
          severity?: string
          source_id: string
          source_table: string
          status?: string
          summary?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          acknowledged_at?: string | null
          created_at?: string
          due_at?: string | null
          id?: string
          item_type?: string
          location_id?: string | null
          organization_id?: string
          owner_id?: string | null
          resolved_at?: string | null
          severity?: string
          source_id?: string
          source_table?: string
          status?: string
          summary?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "unified_inbox_items_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unified_inbox_items_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_counters: {
        Row: {
          metric: string
          organization_id: string
          period_end: string
          period_start: string
          quantity: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          metric: string
          organization_id: string
          period_end: string
          period_start: string
          quantity?: number
          updated_at?: string
        }
        Update: {
          metric?: string
          organization_id?: string
          period_end?: string
          period_start?: string
          quantity?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "usage_counters_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_experience_preferences: {
        Row: {
          biometric_lock: boolean
          compact_mode: boolean
          default_station: string | null
          glove_mode: boolean
          high_contrast: boolean
          locale: string
          organization_id: string
          reduced_motion: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          biometric_lock?: boolean
          compact_mode?: boolean
          default_station?: string | null
          glove_mode?: boolean
          high_contrast?: boolean
          locale?: string
          organization_id: string
          reduced_motion?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          biometric_lock?: boolean
          compact_mode?: boolean
          default_station?: string | null
          glove_mode?: boolean
          high_contrast?: boolean
          locale?: string
          organization_id?: string
          reduced_motion?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_experience_preferences_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      wa_inbound_receipts: {
        Row: {
          received_at: string
          sid: string
        }
        ComputedFields: never
        Insert: {
          received_at?: string
          sid: string
        }
        Update: {
          received_at?: string
          sid?: string
        }
        Relationships: []
      }
      wa_supplier_consent: {
        Row: {
          changed_at: string
          enabled: boolean
          org: string
          phone: string
          site: string
          source_sid: string
          vendor: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          enabled: boolean
          org: string
          phone: string
          site: string
          source_sid: string
          vendor: string
        }
        Update: {
          changed_at?: string
          enabled?: boolean
          org?: string
          phone?: string
          site?: string
          source_sid?: string
          vendor?: string
        }
        Relationships: []
      }
      wa_supplier_orders: {
        Row: {
          approver: string
          code: string
          expires: string
          notice_at: string | null
          notice_state: string | null
          order_id: string
          org: string
          phone: string
          provider_sid: string | null
          released: string
          response_at: string | null
          site: string
          snapshot: string
          state: string
          vendor: string
        }
        ComputedFields: never
        Insert: {
          approver: string
          code?: string
          expires?: string
          notice_at?: string | null
          notice_state?: string | null
          order_id: string
          org: string
          phone: string
          provider_sid?: string | null
          released?: string
          response_at?: string | null
          site: string
          snapshot: string
          state?: string
          vendor: string
        }
        Update: {
          approver?: string
          code?: string
          expires?: string
          notice_at?: string | null
          notice_state?: string | null
          order_id?: string
          org?: string
          phone?: string
          provider_sid?: string | null
          released?: string
          response_at?: string | null
          site?: string
          snapshot?: string
          state?: string
          vendor?: string
        }
        Relationships: [
          {
            foreignKeyName: "wa_supplier_orders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wa_supplier_orders_org_fkey"
            columns: ["org"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wa_supplier_orders_site_fkey"
            columns: ["site"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wa_supplier_orders_vendor_fkey"
            columns: ["vendor"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      waste_entries: {
        Row: {
          cost_eur: number | null
          cost_gbp: number | null
          created_at: string
          id: string
          idempotency_key: string | null
          item: string
          location_id: string | null
          logged_at: string
          note: string | null
          organization_id: string | null
          qty: number
          reason: string
          source_currency: string | null
          stock_posting_eligible: boolean
          unit: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cost_eur?: number | null
          cost_gbp?: number | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          item: string
          location_id?: string | null
          logged_at?: string
          note?: string | null
          organization_id?: string | null
          qty: number
          reason: string
          source_currency?: string | null
          stock_posting_eligible?: boolean
          unit?: string
          user_id: string
        }
        Update: {
          cost_eur?: number | null
          cost_gbp?: number | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          item?: string
          location_id?: string | null
          logged_at?: string
          note?: string | null
          organization_id?: string | null
          qty?: number
          reason?: string
          source_currency?: string | null
          stock_posting_eligible?: boolean
          unit?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_waste_entries_location_organization"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "waste_entries_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waste_entries_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_deliveries: {
        Row: {
          attempts: number
          created_at: string
          delivered_at: string | null
          endpoint_id: string
          event_id: string
          event_type: string
          id: string
          last_error: string | null
          locked_at: string | null
          next_attempt_at: string
          organization_id: string
          payload: NonNullable<Json>
          response_excerpt: string | null
          response_status: number | null
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          delivered_at?: string | null
          endpoint_id: string
          event_id: string
          event_type: string
          id?: string
          last_error?: string | null
          locked_at?: string | null
          next_attempt_at?: string
          organization_id: string
          payload: NonNullable<Json>
          response_excerpt?: string | null
          response_status?: number | null
          status?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          delivered_at?: string | null
          endpoint_id?: string
          event_id?: string
          event_type?: string
          id?: string
          last_error?: string | null
          locked_at?: string | null
          next_attempt_at?: string
          organization_id?: string
          payload?: NonNullable<Json>
          response_excerpt?: string | null
          response_status?: number | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_deliveries_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: false
            referencedRelation: "webhook_endpoints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "webhook_deliveries_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_endpoints: {
        Row: {
          created_at: string
          created_by: string
          disabled_at: string | null
          enabled: boolean
          encrypted_signing_secret: string
          event_types: string[]
          failure_count: number
          id: string
          name: string
          organization_id: string
          signing_secret_hash: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          disabled_at?: string | null
          enabled?: boolean
          encrypted_signing_secret: string
          event_types?: string[]
          failure_count?: number
          id?: string
          name: string
          organization_id?: string
          signing_secret_hash: string
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          created_by?: string
          disabled_at?: string | null
          enabled?: boolean
          encrypted_signing_secret?: string
          event_types?: string[]
          failure_count?: number
          id?: string
          name?: string
          organization_id?: string
          signing_secret_hash?: string
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_endpoints_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_replay_nonces: {
        Row: {
          expires_at: string
          id: string
          integration: string
          nonce_hash: string
          received_at: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          id?: string
          integration: string
          nonce_hash: string
          received_at?: string
        }
        Update: {
          expires_at?: string
          id?: string
          integration?: string
          nonce_hash?: string
          received_at?: string
        }
        Relationships: []
      }
      workflow_runs: {
        Row: {
          assigned_to: string | null
          completed_at: string | null
          created_at: string
          created_by: string
          due_at: string | null
          id: string
          idempotency_key: string
          location_id: string | null
          organization_id: string
          started_at: string | null
          status: string
          template_id: string
          updated_at: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string
          due_at?: string | null
          id?: string
          idempotency_key: string
          location_id?: string | null
          organization_id?: string
          started_at?: string | null
          status?: string
          template_id: string
          updated_at?: string
          version_id: string
        }
        Update: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string
          due_at?: string | null
          id?: string
          idempotency_key?: string
          location_id?: string | null
          organization_id?: string
          started_at?: string | null
          status?: string
          template_id?: string
          updated_at?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_runs_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_runs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_runs_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "workflow_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_runs_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "workflow_template_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_step_results: {
        Row: {
          completed_at: string
          completed_by: string
          evidence: NonNullable<Json>
          id: string
          organization_id: string
          result: NonNullable<Json>
          run_id: string
          status: string
          step_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          completed_by?: string
          evidence?: NonNullable<Json>
          id?: string
          organization_id?: string
          result?: NonNullable<Json>
          run_id: string
          status?: string
          step_id: string
        }
        Update: {
          completed_at?: string
          completed_by?: string
          evidence?: NonNullable<Json>
          id?: string
          organization_id?: string
          result?: NonNullable<Json>
          run_id?: string
          status?: string
          step_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_step_results_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_step_results_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "workflow_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_step_results_step_id_fkey"
            columns: ["step_id"]
            isOneToOne: false
            referencedRelation: "workflow_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_steps: {
        Row: {
          condition: NonNullable<Json>
          created_at: string
          evidence_required: boolean
          id: string
          input_type: string
          instructions: string | null
          organization_id: string
          position: number
          required: boolean
          title: string
          validation: NonNullable<Json>
          version_id: string
        }
        ComputedFields: never
        Insert: {
          condition?: NonNullable<Json>
          created_at?: string
          evidence_required?: boolean
          id?: string
          input_type?: string
          instructions?: string | null
          organization_id?: string
          position: number
          required?: boolean
          title: string
          validation?: NonNullable<Json>
          version_id: string
        }
        Update: {
          condition?: NonNullable<Json>
          created_at?: string
          evidence_required?: boolean
          id?: string
          input_type?: string
          instructions?: string | null
          organization_id?: string
          position?: number
          required?: boolean
          title?: string
          validation?: NonNullable<Json>
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_steps_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_steps_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "workflow_template_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_template_versions: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          change_summary: string | null
          created_at: string
          created_by: string
          id: string
          organization_id: string
          published_at: string | null
          status: string
          template_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          change_summary?: string | null
          created_at?: string
          created_by?: string
          id?: string
          organization_id?: string
          published_at?: string | null
          status?: string
          template_id: string
          version: number
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          change_summary?: string | null
          created_at?: string
          created_by?: string
          id?: string
          organization_id?: string
          published_at?: string | null
          status?: string
          template_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "workflow_template_versions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_template_versions_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "workflow_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_templates: {
        Row: {
          active_version_id: string | null
          category: string
          created_at: string
          created_by: string
          id: string
          is_active: boolean
          location_id: string | null
          name: string
          organization_id: string
          recurrence: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_version_id?: string | null
          category?: string
          created_at?: string
          created_by?: string
          id?: string
          is_active?: boolean
          location_id?: string | null
          name: string
          organization_id?: string
          recurrence?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          active_version_id?: string | null
          category?: string
          created_at?: string
          created_by?: string
          id?: string
          is_active?: boolean
          location_id?: string | null
          name?: string
          organization_id?: string
          recurrence?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_templates_active_version_fk"
            columns: ["organization_id", "active_version_id"]
            isOneToOne: false
            referencedRelation: "workflow_template_versions"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "workflow_templates_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_templates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_franchise_invite: {
        Args: { p_code: string; p_mode: string }
        Returns: string
      }
      accept_inspector_invitation: { Args: { p_token: string }; Returns: Json }
      accept_organization_invitation: {
        Args: { p_token: string }
        Returns: Json
      }
      acknowledge_my_induction: {
        Args: { p_assignment_id: string }
        Returns: string
      }
      assert_tenant_invite_allowed: {
        Args: {
          p_role: Database["public"]["Enums"]["app_role"]
          p_role_profile_id?: string
        }
        Returns: Json
      }
      bootstrap_my_organization: {
        Args: {
          p_business_state?: string
          p_location_name?: string
          p_modules?: string[]
          p_name: string
        }
        Returns: Json
      }
      can_contribute_to_organization: {
        Args: { p_organization_id: string }
        Returns: boolean
      }
      can_create_itemised_purchase: {
        Args: { p_actor: string; p_org: string; p_site: string }
        Returns: boolean
      }
      can_manage_organization: {
        Args: { p_organization_id: string }
        Returns: boolean
      }
      can_operate_record: {
        Args: {
          p_actor_id: string
          p_location_id?: string
          p_organization_id: string
        }
        Returns: boolean
      }
      can_read_organization: {
        Args: { p_organization_id: string }
        Returns: boolean
      }
      cancel_franchise_invite: { Args: { p_id: string }; Returns: string }
      check_trial_tip: {
        Args: { p_job: string; p_org: string; p_recipient: string }
        Returns: number
      }
      claim_file_scan_jobs: {
        Args: { p_limit?: number }
        Returns: {
          attempts: number
          completed_at: string | null
          created_at: string
          document_id: string
          id: string
          last_error: string | null
          locked_at: string | null
          next_attempt_at: string
          organization_id: string
          provider_reference: string | null
          result: NonNullable<Json>
          status: string
          storage_path: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "file_scan_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_webhook_deliveries: {
        Args: { p_limit?: number }
        Returns: {
          attempts: number
          created_at: string
          delivered_at: string | null
          endpoint_id: string
          event_id: string
          event_type: string
          id: string
          last_error: string | null
          locked_at: string | null
          next_attempt_at: string
          organization_id: string
          payload: NonNullable<Json>
          response_excerpt: string | null
          response_status: number | null
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "webhook_deliveries"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      clear_health_exclusion: {
        Args: { p_clearance_note?: string; p_record_id: string }
        Returns: string
      }
      complete_workflow_run: {
        Args: { p_run_id: string }
        Returns: {
          assigned_to: string | null
          completed_at: string | null
          created_at: string
          created_by: string
          due_at: string | null
          id: string
          idempotency_key: string
          location_id: string | null
          organization_id: string
          started_at: string | null
          status: string
          template_id: string
          updated_at: string
          version_id: string
        }
        SetofOptions: {
          from: "*"
          to: "workflow_runs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      configure_my_dishbee_runtime: {
        Args: {
          p_dishbee_tenant: string
          p_locations: Json
          p_organization: string
          p_status?: string
          p_token_hash: string
        }
        Returns: string
      }
      consume_rate_limit: {
        Args: {
          p_bucket_key: string
          p_limit: number
          p_window_seconds: number
        }
        Returns: boolean
      }
      create_franchise_invite: { Args: { p_mode: string }; Returns: Json }
      create_itemised_purchase: {
        Args: {
          p_actor: string
          p_lines: Json
          p_org: string
          p_request: string
          p_site: string
          p_supplier: string
        }
        Returns: Json
      }
      create_support_case: {
        Args: {
          p_category: string
          p_message: string
          p_priority?: string
          p_subject: string
        }
        Returns: string
      }
      current_location_id: { Args: Record<PropertyKey, never>; Returns: string }
      current_organization_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_user_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["app_role"]
      }
      custom_role_allows: {
        Args: { p_organization_id: string; p_permissions: string[] }
        Returns: boolean
      }
      decide_high_risk_action: {
        Args: { p_approve: boolean; p_reason: string; p_request_id: string }
        Returns: {
          action: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          executed_at: string | null
          expires_at: string
          id: string
          organization_id: string
          payload: NonNullable<Json>
          reason: string
          requested_by: string
          resource_id: string | null
          resource_type: string | null
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "high_risk_action_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      default_role_actions: {
        Args: { p_role: Database["public"]["Enums"]["app_role"] }
        Returns: string[]
      }
      disable_my_push_token: { Args: { p_token: string }; Returns: undefined }
      dispatch_operations_control: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      eligible_trial_tips: {
        Args: Record<PropertyKey, never>
        Returns: {
          consent_version: string
          day_no: number
          local_date: string
          org: string
          recipient: string
        }[]
      }
      enqueue_trial_tips: { Args: Record<PropertyKey, never>; Returns: number }
      get_document_scan_status: {
        Args: { p_document_id: string }
        Returns: string
      }
      get_my_business_network: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_context: { Args: Record<PropertyKey, never>; Returns: Json }
      get_my_dishbee_runtime: {
        Args: { p_organization: string }
        Returns: Json
      }
      get_my_entitlements: { Args: Record<PropertyKey, never>; Returns: Json }
      get_my_food_hygiene_register: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_platform_context: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_workspace_choices: {
        Args: Record<PropertyKey, never>
        Returns: {
          location_id: string
          location_name: string
          organization_id: string
          organization_name: string
          role: string
        }[]
      }
      get_platform_credit_control_cases: {
        Args: Record<PropertyKey, never>
        Returns: {
          access_restricted_at: string
          grace_ends_at: string
          id: string
          internal_note: string
          last_contacted_at: string
          last_notified_stage: string
          next_action_at: string
          organization_id: string
          organization_name: string
          payment_failed_at: string
          status: string
          subscription_status: string
          updated_at: string
        }[]
      }
      get_platform_customers: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_locations: number
          active_memberships: number
          created_at: string
          current_period_end: string
          organization_id: string
          organization_name: string
          organization_slug: string
          plan: string
          subscription_status: string
          trial_ends_at: string
        }[]
      }
      get_platform_customers_v2: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_assets: number
          active_locations: number
          active_memberships: number
          created_at: string
          current_period_end: string
          events_30d: number
          location_limit: number
          mrr_pence: number
          organization_id: string
          organization_name: string
          organization_slug: string
          plan: string
          seats: number
          service_status: string
          service_status_reason: string
          subscription_status: string
          trial_ends_at: string
        }[]
      }
      get_platform_dashboard: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_platform_operators: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          display_name: string
          email: string
          role: Database["public"]["Enums"]["platform_operator_role"]
          status: string
          user_id: string
        }[]
      }
      get_platform_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      get_platform_plans: {
        Args: Record<PropertyKey, never>
        Returns: {
          active: boolean
          code: string
          created_at: string
          custom_roles_limit: number
          display_order: number
          enabled_modules: string[]
          included_seats: number
          max_locations: number
          monthly_price_pence: number | null
          name: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "platform_plan_catalog"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_tenant_admin_overview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_tenant_locations: {
        Args: Record<PropertyKey, never>
        Returns: {
          address: Json
          business_state: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          timezone: string
        }[]
      }
      get_tenant_team: {
        Args: Record<PropertyKey, never>
        Returns: {
          accepted_at: string
          created_at: string
          default_location_id: string
          email: string
          full_name: string
          location_name: string
          membership_id: string
          role: Database["public"]["Enums"]["app_role"]
          role_name: string
          role_profile_id: string
          status: string
          user_id: string
        }[]
      }
      get_waste_stock_review: { Args: { p_waste_id: string }; Returns: Json }
      has_org_permission: {
        Args: { p_organization_id: string; p_permission: string }
        Returns: boolean
      }
      has_org_role: {
        Args: {
          p_organization_id: string
          p_roles: Database["public"]["Enums"]["app_role"][]
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_valid_inspector_grant: {
        Args: {
          p_location_id?: string
          p_organization_id: string
          p_scope?: string
        }
        Returns: boolean
      }
      increment_usage: {
        Args: {
          p_metric: string
          p_organization_id: string
          p_quantity?: number
        }
        Returns: number
      }
      ingest_dishbee_trace_order: {
        Args: {
          p_connection: string
          p_event_hash: string
          p_event_key: string
          p_items: Json
          p_location: string
          p_occurred_at: string
          p_order_reference: string
        }
        Returns: Json
      }
      is_inspector: { Args: { _user_id: string }; Returns: boolean }
      is_manager_or_owner: { Args: { _user_id: string }; Returns: boolean }
      is_platform_operator: {
        Args: {
          p_roles?: Database["public"]["Enums"]["platform_operator_role"][]
          p_user_id: string
        }
        Returns: boolean
      }
      is_valid_profile_context: {
        Args: { p_location_id: string; p_organization_id: string }
        Returns: boolean
      }
      link_dishbee_trace_batch: {
        Args: { p_batch_id: string; p_evidence_note: string; p_line_id: string }
        Returns: Json
      }
      link_purchase_order_receipt: {
        Args: { p_confirm: boolean; p_order_id: string; p_receipt_id: string }
        Returns: Json
      }
      manage_tenant_location: {
        Args: {
          p_action: string
          p_business_state?: string
          p_location_id?: string
          p_name?: string
        }
        Returns: string
      }
      manage_tenant_member: {
        Args: {
          p_default_location_id: string
          p_membership_id: string
          p_role: Database["public"]["Enums"]["app_role"]
          p_role_profile_id: string
          p_status: string
        }
        Returns: undefined
      }
      my_trial_tips: {
        Args: { p_actor: string; p_enable?: boolean; p_org: string }
        Returns: boolean
      }
      owner_kitchens: {
        Args: { p_actor: string; p_org: string }
        Returns: Json
      }
      platform_configure_dishbee_runtime: {
        Args: {
          p_actor_user: string
          p_dishbee_tenant: string
          p_locations: Json
          p_organization: string
          p_status?: string
          p_token_hash: string
        }
        Returns: string
      }
      platform_get_tenant_setups: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      platform_launch_tenant_setup: {
        Args: { p_id: string; p_reason: string; p_revision: number }
        Returns: string
      }
      platform_manage_credit_control_case: {
        Args: {
          p_case_id: string
          p_next_action_at?: string
          p_note: string
          p_status: string
        }
        Returns: undefined
      }
      platform_manage_operator: {
        Args: {
          p_reason: string
          p_role: Database["public"]["Enums"]["platform_operator_role"]
          p_status: string
          p_user_id: string
        }
        Returns: undefined
      }
      platform_manage_support_case: {
        Args: {
          p_case_id: string
          p_internal?: boolean
          p_message?: string
          p_priority: string
          p_status: string
        }
        Returns: undefined
      }
      platform_manage_tenant: {
        Args: {
          p_action: string
          p_contract_mrr_pence?: number
          p_location_limit?: number
          p_organization_id: string
          p_plan?: string
          p_reason: string
          p_seats?: number
          p_subscription_status?: string
        }
        Returns: undefined
      }
      platform_map_dishbee_entity: {
        Args: {
          p_connection: string
          p_dishbee_id: string
          p_dishbee_type: string
          p_haccora_id: string
          p_haccora_type: string
          p_metadata?: Json
        }
        Returns: boolean
      }
      platform_save_tenant_setup: {
        Args: {
          p_address_line: string
          p_business_name: string
          p_id: string
          p_intended_plan: string
          p_location_name: string
          p_owner_email: string
          p_postcode: string
          p_requested_addons: string[]
          p_revision: number
          p_slug: string
        }
        Returns: string
      }
      platform_update_contact_request: {
        Args: { p_request_id: string; p_status: string }
        Returns: undefined
      }
      post_goods_in_to_stock: {
        Args: {
          p_confirm_unposted: boolean
          p_expected_balance: number
          p_expected_updated_at: string
          p_receipt_id: string
          p_stock_item_id: string
        }
        Returns: Json
      }
      post_waste_to_stock: {
        Args: {
          p_confirm_not_deducted: boolean
          p_expected_balance: number
          p_expected_updated_at: string
          p_expected_waste_name: string
          p_expected_waste_qty: number
          p_expected_waste_unit: string
          p_stock_item_id: string
          p_waste_id: string
        }
        Returns: Json
      }
      purchase_order_site_permission: {
        Args: { p_action: string; p_location: string; p_organization: string }
        Returns: boolean
      }
      reconcile_billing_access: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      record_asset_scan: {
        Args: {
          p_accuracy_metres?: number
          p_client_scanned_at?: string
          p_latitude?: number
          p_longitude?: number
          p_qr_token: string
          p_source: string
        }
        Returns: Json
      }
      record_evidence_export: {
        Args: { p_from: string; p_to: string }
        Returns: undefined
      }
      record_food_hygiene_qualification: {
        Args: {
          p_completed_on: string
          p_document_id: string
          p_level: number
          p_membership_id: string
          p_provider: string
          p_provider_expires_on: string
          p_reference: string
          p_renewal_due_on: string
          p_title: string
        }
        Returns: string
      }
      record_haccp_plan: {
        Args: { p_approve?: boolean; p_plan: Json; p_statement?: string }
        Returns: Json
      }
      record_security_event: {
        Args: {
          p_event_type: string
          p_ip_hash?: string
          p_metadata?: Json
          p_severity?: string
          p_source?: string
          p_user_agent_hash?: string
        }
        Returns: string
      }
      record_service_job_heartbeat: {
        Args: {
          p_job_name: string
          p_result?: Json
          p_started_at: string
          p_status: string
        }
        Returns: undefined
      }
      register_device_session: {
        Args: {
          p_assurance_level?: string
          p_device_label: string
          p_ip_hash?: string
          p_platform: string
          p_session_fingerprint: string
          p_user_agent_hash?: string
        }
        Returns: string
      }
      register_my_push_token: {
        Args: { p_platform: string; p_token: string }
        Returns: undefined
      }
      require_tenant_setup_operator: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      review_ingredient_change: {
        Args: {
          p_approve: boolean
          p_request_id: string
          p_review_note: string
        }
        Returns: Json
      }
      revoke_food_hygiene_qualification: {
        Args: { p_id: string; p_reason: string }
        Returns: string
      }
      revoke_franchise_link: { Args: { p_id: string }; Returns: string }
      save_tenant_role: {
        Args: {
          p_action_permissions: string[]
          p_base_role: Database["public"]["Enums"]["app_role"]
          p_name: string
          p_role_id: string
        }
        Returns: string
      }
      select_my_workspace: {
        Args: { p_location: string; p_organization: string }
        Returns: Json
      }
      set_my_notification_preferences: {
        Args: {
          p_email_enabled?: boolean
          p_push_enabled?: boolean
          p_weekly_digest?: boolean
        }
        Returns: undefined
      }
      set_my_notification_schedule: {
        Args: {
          p_expiry_alerts_enabled?: boolean
          p_issue_alerts_enabled?: boolean
          p_start_of_day_enabled?: boolean
          p_start_of_day_local_time?: string
        }
        Returns: undefined
      }
      set_traceability_batch_hold: {
        Args: {
          p_batch_id: string
          p_quarantine: boolean
          p_reason: string
          p_recall_id?: string
        }
        Returns: Json
      }
      stock_receipt_identity: {
        Args: {
          p_receipt: Omit<
            Database["public"]["Tables"]["goods_in_logs"]["Row"],
            Database["public"]["Tables"]["goods_in_logs"]["ComputedFields"]
          >
        }
        Returns: string
      }
      stock_site_access: {
        Args: { p_location: string; p_organization: string; p_write: boolean }
        Returns: boolean
      }
      supplier_evidence: {
        Args: {
          p_actor: string
          p_kind?: string
          p_order: string
          p_org: string
          p_pence?: number
          p_reference?: string
          p_site: string
        }
        Returns: Json
      }
      support_add_case_message: {
        Args: { p_case_id: string; p_message: string }
        Returns: string
      }
      sync_credit_control_case: {
        Args: {
          p_access_restricted_at?: string
          p_grace_ends_at?: string
          p_organization_id: string
          p_payment_failed_at?: string
          p_subscription_status: string
        }
        Returns: string
      }
      tenant_capacity_changes_allowed: {
        Args: { p_organization_id: string }
        Returns: boolean
      }
      transition_corrective_action: {
        Args: {
          p_action_id: string
          p_evidence?: Json
          p_note?: string
          p_status: string
        }
        Returns: {
          category: string
          closed_at: string | null
          completed_at: string | null
          corrective_action: string | null
          created_at: string
          created_by: string
          description: string
          due_at: string | null
          escalated_at: string | null
          evidence: NonNullable<Json>
          id: string
          immediate_action: string | null
          location_id: string | null
          organization_id: string
          owner_id: string | null
          preventive_action: string | null
          root_cause: string | null
          severity: string
          source_id: string
          source_table: string
          status: string
          updated_at: string
          verified_at: string | null
          verified_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "corrective_actions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      transition_recall_status: {
        Args: {
          p_expected_status: string
          p_next_status: string
          p_reason: string
          p_recall_id: string
        }
        Returns: string
      }
      try_uuid: { Args: { p_value: string }; Returns: string }
      wa_claim_notice: { Args: { p_org: string }; Returns: Json }
      wa_finish_notice: {
        Args: { p_code: string; p_org: string; p_sid: string }
        Returns: boolean
      }
      wa_order_text: { Args: { p_order: string }; Returns: string }
      wa_receive: {
        Args: {
          p_action: string
          p_code: string
          p_org: string
          p_phone: string
          p_sid: string
        }
        Returns: string
      }
      wa_release: {
        Args: {
          p_action: string
          p_actor: string
          p_order: string
          p_org: string
          p_phone?: string
          p_preview?: string
          p_site: string
        }
        Returns: Json
      }
    }
    Enums: {
      app_role: "owner" | "manager" | "chef" | "staff" | "inspector"
      platform_operator_role:
        | "platform_owner"
        | "platform_support"
        | "platform_auditor"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["owner", "manager", "chef", "staff", "inspector"],
      platform_operator_role: [
        "platform_owner",
        "platform_support",
        "platform_auditor",
      ],
    },
  },
} as const
