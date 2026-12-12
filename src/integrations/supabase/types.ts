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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          id: number
          thresholds: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          thresholds?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          id?: number
          thresholds?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor: string | null
          at: string
          detail: Json | null
          id: number
          target: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          at?: string
          detail?: Json | null
          id?: never
          target?: string | null
        }
        Update: {
          action?: string
          actor?: string | null
          at?: string
          detail?: Json | null
          id?: never
          target?: string | null
        }
        Relationships: []
      }
      canteens: {
        Row: {
          is_sample: boolean
          license: string
          name: string
          region: string
        }
        ComputedFields: never
        Insert: {
          is_sample?: boolean
          license: string
          name: string
          region?: string
        }
        Update: {
          is_sample?: boolean
          license?: string
          name?: string
          region?: string
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          role: string
          thread_id: string
          tools: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          content?: string
          created_at?: string
          id?: string
          role: string
          thread_id: string
          tools?: NonNullable<Json>
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          role?: string
          thread_id?: string
          tools?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_threads: {
        Row: {
          created_at: string
          id: string
          owner_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          owner_id?: string | null
          title?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          owner_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      corrections: {
        Row: {
          contact_enc: string | null
          content: string
          created_at: string
          id: string
          license: string | null
          month: string | null
          resolution: string | null
          resolved_at: string | null
          reviewer: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          contact_enc?: string | null
          content: string
          created_at?: string
          id?: string
          license?: string | null
          month?: string | null
          resolution?: string | null
          resolved_at?: string | null
          reviewer?: string | null
          status?: string
        }
        Update: {
          contact_enc?: string | null
          content?: string
          created_at?: string
          id?: string
          license?: string | null
          month?: string | null
          resolution?: string | null
          resolved_at?: string | null
          reviewer?: string | null
          status?: string
        }
        Relationships: []
      }
      datasets: {
        Row: {
          created_at: string
          downloaded_on: string | null
          file_name: string
          id: string
          is_sample: boolean
          mapping: NonNullable<Json>
          report: NonNullable<Json>
          review_status: string
          reviewed_at: string | null
          reviewed_by: string | null
          row_count: number
          source_name: string | null
          source_platform: string
          status: string
          table_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          downloaded_on?: string | null
          file_name: string
          id?: string
          is_sample?: boolean
          mapping?: NonNullable<Json>
          report?: NonNullable<Json>
          review_status?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          row_count?: number
          source_name?: string | null
          source_platform?: string
          status?: string
          table_type: string
        }
        Update: {
          created_at?: string
          downloaded_on?: string | null
          file_name?: string
          id?: string
          is_sample?: boolean
          mapping?: NonNullable<Json>
          report?: NonNullable<Json>
          review_status?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          row_count?: number
          source_name?: string | null
          source_platform?: string
          status?: string
          table_type?: string
        }
        Relationships: []
      }
      menu_feedback: {
        Row: {
          created_at: string
          disliked: string[]
          environment: number
          freshness: number
          hygiene: number
          id: string
          liked: string[]
          menu_id: string
          price: number
          restrictions: string[]
          speed: number
          updated_at: string
          user_id: string
          variety: number
          wish: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          disliked?: string[]
          environment: number
          freshness: number
          hygiene: number
          id?: string
          liked?: string[]
          menu_id: string
          price: number
          restrictions?: string[]
          speed: number
          updated_at?: string
          user_id: string
          variety: number
          wish?: string
        }
        Update: {
          created_at?: string
          disliked?: string[]
          environment?: number
          freshness?: number
          hygiene?: number
          id?: string
          liked?: string[]
          menu_id?: string
          price?: number
          restrictions?: string[]
          speed?: number
          updated_at?: string
          user_id?: string
          variety?: number
          wish?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_feedback_menu_id_fkey"
            columns: ["menu_id"]
            isOneToOne: false
            referencedRelation: "weekly_menus"
            referencedColumns: ["id"]
          },
        ]
      }
      monthly_metrics: {
        Row: {
          alert_avg_min: number | null
          alert_count: number
          alert_unhandled: number
          check_count: number
          check_failed: number
          diners: number | null
          disinfection_days: number
          disinfection_records: number
          filings: number | null
          filings_dup: number | null
          filings_matched: number | null
          gap_amount: number | null
          invoice_amount: number | null
          invoice_days: number
          invoice_no_pay: number | null
          invoice_products: number
          invoice_records: number
          license: string
          meal_spend: number | null
          menu_records: number
          month: string
          open_days: number
          paid_amount: number | null
          pay_no_invoice: number | null
          retention_days: number
          retention_ok: number
          retention_records: number
          retention_timed: number
          swill_kg: number | null
          top_supplier: string | null
          top_supplier_share: number | null
          trace_records: number
          traced_products: number
        }
        ComputedFields: never
        Insert: {
          alert_avg_min?: number | null
          alert_count?: number
          alert_unhandled?: number
          check_count?: number
          check_failed?: number
          diners?: number | null
          disinfection_days?: number
          disinfection_records?: number
          filings?: number | null
          filings_dup?: number | null
          filings_matched?: number | null
          gap_amount?: number | null
          invoice_amount?: number | null
          invoice_days?: number
          invoice_no_pay?: number | null
          invoice_products?: number
          invoice_records?: number
          license: string
          meal_spend?: number | null
          menu_records?: number
          month: string
          open_days?: number
          paid_amount?: number | null
          pay_no_invoice?: number | null
          retention_days?: number
          retention_ok?: number
          retention_records?: number
          retention_timed?: number
          swill_kg?: number | null
          top_supplier?: string | null
          top_supplier_share?: number | null
          trace_records?: number
          traced_products?: number
        }
        Update: {
          alert_avg_min?: number | null
          alert_count?: number
          alert_unhandled?: number
          check_count?: number
          check_failed?: number
          diners?: number | null
          disinfection_days?: number
          disinfection_records?: number
          filings?: number | null
          filings_dup?: number | null
          filings_matched?: number | null
          gap_amount?: number | null
          invoice_amount?: number | null
          invoice_days?: number
          invoice_no_pay?: number | null
          invoice_products?: number
          invoice_records?: number
          license?: string
          meal_spend?: number | null
          menu_records?: number
          month?: string
          open_days?: number
          paid_amount?: number | null
          pay_no_invoice?: number | null
          retention_days?: number
          retention_ok?: number
          retention_records?: number
          retention_timed?: number
          swill_kg?: number | null
          top_supplier?: string | null
          top_supplier_share?: number | null
          trace_records?: number
          traced_products?: number
        }
        Relationships: []
      }
      rec_cert_tag: {
        Row: {
          batch_no: string | null
          category: string | null
          cert_no: string | null
          dataset_id: string
          id: number
          issue_date: string | null
          license: string | null
          subject: string | null
        }
        ComputedFields: never
        Insert: {
          batch_no?: string | null
          category?: string | null
          cert_no?: string | null
          dataset_id: string
          id?: number
          issue_date?: string | null
          license?: string | null
          subject?: string | null
        }
        Update: {
          batch_no?: string | null
          category?: string | null
          cert_no?: string | null
          dataset_id?: string
          id?: number
          issue_date?: string | null
          license?: string | null
          subject?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_cert_tag_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      rec_check: {
        Row: {
          check_date: string | null
          dataset_id: string
          id: number
          license: string
          passed: boolean | null
          result: string | null
          source: string | null
        }
        ComputedFields: never
        Insert: {
          check_date?: string | null
          dataset_id: string
          id?: number
          license: string
          passed?: boolean | null
          result?: string | null
          source?: string | null
        }
        Update: {
          check_date?: string | null
          dataset_id?: string
          id?: number
          license?: string
          passed?: boolean | null
          result?: string | null
          source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_check_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      rec_diners: {
        Row: {
          dataset_id: string
          dine_date: string | null
          id: number
          license: string
          meal: string | null
          persons: number | null
        }
        ComputedFields: never
        Insert: {
          dataset_id: string
          dine_date?: string | null
          id?: number
          license: string
          meal?: string | null
          persons?: number | null
        }
        Update: {
          dataset_id?: string
          dine_date?: string | null
          id?: number
          license?: string
          meal?: string | null
          persons?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_diners_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      rec_disinfection: {
        Row: {
          dataset_id: string
          duration_min: number | null
          id: number
          license: string
          start_at: string | null
        }
        ComputedFields: never
        Insert: {
          dataset_id: string
          duration_min?: number | null
          id?: number
          license: string
          start_at?: string | null
        }
        Update: {
          dataset_id?: string
          duration_min?: number | null
          id?: number
          license?: string
          start_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_disinfection_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      rec_fund_flow: {
        Row: {
          amount: number | null
          bill_no: string | null
          dataset_id: string
          id: number
          license: string
          pay_date: string | null
          payee: string | null
          payer: string | null
          summary: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          bill_no?: string | null
          dataset_id: string
          id?: number
          license: string
          pay_date?: string | null
          payee?: string | null
          payer?: string | null
          summary?: string | null
        }
        Update: {
          amount?: number | null
          bill_no?: string | null
          dataset_id?: string
          id?: number
          license?: string
          pay_date?: string | null
          payee?: string | null
          payer?: string | null
          summary?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_fund_flow_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      rec_invoice: {
        Row: {
          amount: number | null
          dataset_id: string
          delivered_on: string | null
          id: number
          license: string
          order_no: string | null
          product: string | null
          supplier: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          dataset_id: string
          delivered_on?: string | null
          id?: number
          license: string
          order_no?: string | null
          product?: string | null
          supplier?: string | null
        }
        Update: {
          amount?: number | null
          dataset_id?: string
          delivered_on?: string | null
          id?: number
          license?: string
          order_no?: string | null
          product?: string | null
          supplier?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_invoice_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      rec_meal_fee: {
        Row: {
          balance: number | null
          bill_no: string | null
          dataset_id: string
          expense: number | null
          id: number
          income: number | null
          license: string
          month: string | null
        }
        ComputedFields: never
        Insert: {
          balance?: number | null
          bill_no?: string | null
          dataset_id: string
          expense?: number | null
          id?: number
          income?: number | null
          license: string
          month?: string | null
        }
        Update: {
          balance?: number | null
          bill_no?: string | null
          dataset_id?: string
          expense?: number | null
          id?: number
          income?: number | null
          license?: string
          month?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_meal_fee_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      rec_menu: {
        Row: {
          dataset_id: string
          dish: string | null
          id: number
          license: string
          meal: string | null
          menu_date: string | null
        }
        ComputedFields: never
        Insert: {
          dataset_id: string
          dish?: string | null
          id?: number
          license: string
          meal?: string | null
          menu_date?: string | null
        }
        Update: {
          dataset_id?: string
          dish?: string | null
          id?: number
          license?: string
          meal?: string | null
          menu_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_menu_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      rec_purchase_filing: {
        Row: {
          arrive_date: string | null
          batch_no: string | null
          category: string | null
          dataset_id: string
          filing_no: string | null
          id: number
          license: string
          quantity: string | null
          supplier: string | null
        }
        ComputedFields: never
        Insert: {
          arrive_date?: string | null
          batch_no?: string | null
          category?: string | null
          dataset_id: string
          filing_no?: string | null
          id?: number
          license: string
          quantity?: string | null
          supplier?: string | null
        }
        Update: {
          arrive_date?: string | null
          batch_no?: string | null
          category?: string | null
          dataset_id?: string
          filing_no?: string | null
          id?: number
          license?: string
          quantity?: string | null
          supplier?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_purchase_filing_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      rec_retention: {
        Row: {
          dataset_id: string
          destroy_at: string | null
          dish: string | null
          id: number
          license: string
          meal: string | null
          sample_at: string | null
        }
        ComputedFields: never
        Insert: {
          dataset_id: string
          destroy_at?: string | null
          dish?: string | null
          id?: number
          license: string
          meal?: string | null
          sample_at?: string | null
        }
        Update: {
          dataset_id?: string
          destroy_at?: string | null
          dish?: string | null
          id?: number
          license?: string
          meal?: string | null
          sample_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_retention_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      rec_swill: {
        Row: {
          collector: string | null
          dataset_id: string
          id: number
          license: string
          record_date: string | null
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          collector?: string | null
          dataset_id: string
          id?: number
          license: string
          record_date?: string | null
          weight_kg?: number | null
        }
        Update: {
          collector?: string | null
          dataset_id?: string
          id?: number
          license?: string
          record_date?: string | null
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_swill_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      rec_temp_alert: {
        Row: {
          alert_at: string | null
          dataset_id: string
          duration_min: number | null
          handled: boolean | null
          handling: string | null
          id: number
          license: string
          reading: string | null
        }
        ComputedFields: never
        Insert: {
          alert_at?: string | null
          dataset_id: string
          duration_min?: number | null
          handled?: boolean | null
          handling?: string | null
          id?: number
          license: string
          reading?: string | null
        }
        Update: {
          alert_at?: string | null
          dataset_id?: string
          duration_min?: number | null
          handled?: boolean | null
          handling?: string | null
          id?: number
          license?: string
          reading?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_temp_alert_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      rec_trace: {
        Row: {
          dataset_id: string
          food_name: string | null
          id: number
          license: string
          quantity: string | null
          record_date: string | null
        }
        ComputedFields: never
        Insert: {
          dataset_id: string
          food_name?: string | null
          id?: number
          license: string
          quantity?: string | null
          record_date?: string | null
        }
        Update: {
          dataset_id?: string
          food_name?: string | null
          id?: number
          license?: string
          quantity?: string | null
          record_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_trace_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      rec_znm_promise: {
        Row: {
          batch_no: string | null
          category: string | null
          dataset_id: string
          id: number
          license: string | null
          subject: string | null
          valid_from: string | null
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          batch_no?: string | null
          category?: string | null
          dataset_id: string
          id?: number
          license?: string | null
          subject?: string | null
          valid_from?: string | null
          valid_to?: string | null
        }
        Update: {
          batch_no?: string | null
          category?: string | null
          dataset_id?: string
          id?: number
          license?: string | null
          subject?: string | null
          valid_from?: string | null
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_znm_promise_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      review_flags: {
        Row: {
          conclusion: string | null
          license: string
          month: string
          note: string | null
          reviewed: boolean
          reviewer: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conclusion?: string | null
          license: string
          month: string
          note?: string | null
          reviewed?: boolean
          reviewer?: string | null
          updated_at?: string
        }
        Update: {
          conclusion?: string | null
          license?: string
          month?: string
          note?: string | null
          reviewed?: boolean
          reviewer?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      weekly_menus: {
        Row: {
          canteen_name: string
          created_at: string
          created_by: string | null
          id: string
          is_sample: boolean
          items: NonNullable<Json>
          raw_text: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          canteen_name: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_sample?: boolean
          items?: NonNullable<Json>
          raw_text?: string
          week_start: string
        }
        Update: {
          canteen_name?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_sample?: boolean
          items?: NonNullable<Json>
          raw_text?: string
          week_start?: string
        }
        Relationships: []
      }
    }
    Views: {
      approved_rec_cert_tag: {
        Row: {
          batch_no: string | null
          category: string | null
          cert_no: string | null
          dataset_id: string | null
          id: number | null
          issue_date: string | null
          license: string | null
          subject: string | null
        }
        ComputedFields: never
        Insert: {
          batch_no?: string | null
          category?: string | null
          cert_no?: string | null
          dataset_id?: string | null
          id?: number | null
          issue_date?: string | null
          license?: string | null
          subject?: string | null
        }
        Update: {
          batch_no?: string | null
          category?: string | null
          cert_no?: string | null
          dataset_id?: string | null
          id?: number | null
          issue_date?: string | null
          license?: string | null
          subject?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_cert_tag_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      approved_rec_check: {
        Row: {
          check_date: string | null
          dataset_id: string | null
          id: number | null
          license: string | null
          passed: boolean | null
          result: string | null
          source: string | null
        }
        ComputedFields: never
        Insert: {
          check_date?: string | null
          dataset_id?: string | null
          id?: number | null
          license?: string | null
          passed?: boolean | null
          result?: string | null
          source?: string | null
        }
        Update: {
          check_date?: string | null
          dataset_id?: string | null
          id?: number | null
          license?: string | null
          passed?: boolean | null
          result?: string | null
          source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_check_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      approved_rec_diners: {
        Row: {
          dataset_id: string | null
          dine_date: string | null
          id: number | null
          license: string | null
          meal: string | null
          persons: number | null
        }
        ComputedFields: never
        Insert: {
          dataset_id?: string | null
          dine_date?: string | null
          id?: number | null
          license?: string | null
          meal?: string | null
          persons?: number | null
        }
        Update: {
          dataset_id?: string | null
          dine_date?: string | null
          id?: number | null
          license?: string | null
          meal?: string | null
          persons?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_diners_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      approved_rec_disinfection: {
        Row: {
          dataset_id: string | null
          duration_min: number | null
          id: number | null
          license: string | null
          start_at: string | null
        }
        ComputedFields: never
        Insert: {
          dataset_id?: string | null
          duration_min?: number | null
          id?: number | null
          license?: string | null
          start_at?: string | null
        }
        Update: {
          dataset_id?: string | null
          duration_min?: number | null
          id?: number | null
          license?: string | null
          start_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_disinfection_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      approved_rec_fund_flow: {
        Row: {
          amount: number | null
          bill_no: string | null
          dataset_id: string | null
          id: number | null
          license: string | null
          pay_date: string | null
          payee: string | null
          payer: string | null
          summary: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          bill_no?: string | null
          dataset_id?: string | null
          id?: number | null
          license?: string | null
          pay_date?: string | null
          payee?: string | null
          payer?: string | null
          summary?: string | null
        }
        Update: {
          amount?: number | null
          bill_no?: string | null
          dataset_id?: string | null
          id?: number | null
          license?: string | null
          pay_date?: string | null
          payee?: string | null
          payer?: string | null
          summary?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_fund_flow_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      approved_rec_invoice: {
        Row: {
          amount: number | null
          dataset_id: string | null
          delivered_on: string | null
          id: number | null
          license: string | null
          order_no: string | null
          product: string | null
          supplier: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          dataset_id?: string | null
          delivered_on?: string | null
          id?: number | null
          license?: string | null
          order_no?: string | null
          product?: string | null
          supplier?: string | null
        }
        Update: {
          amount?: number | null
          dataset_id?: string | null
          delivered_on?: string | null
          id?: number | null
          license?: string | null
          order_no?: string | null
          product?: string | null
          supplier?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_invoice_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      approved_rec_meal_fee: {
        Row: {
          balance: number | null
          bill_no: string | null
          dataset_id: string | null
          expense: number | null
          id: number | null
          income: number | null
          license: string | null
          month: string | null
        }
        ComputedFields: never
        Insert: {
          balance?: number | null
          bill_no?: string | null
          dataset_id?: string | null
          expense?: number | null
          id?: number | null
          income?: number | null
          license?: string | null
          month?: string | null
        }
        Update: {
          balance?: number | null
          bill_no?: string | null
          dataset_id?: string | null
          expense?: number | null
          id?: number | null
          income?: number | null
          license?: string | null
          month?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_meal_fee_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      approved_rec_menu: {
        Row: {
          dataset_id: string | null
          dish: string | null
          id: number | null
          license: string | null
          meal: string | null
          menu_date: string | null
        }
        ComputedFields: never
        Insert: {
          dataset_id?: string | null
          dish?: string | null
          id?: number | null
          license?: string | null
          meal?: string | null
          menu_date?: string | null
        }
        Update: {
          dataset_id?: string | null
          dish?: string | null
          id?: number | null
          license?: string | null
          meal?: string | null
          menu_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_menu_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      approved_rec_purchase_filing: {
        Row: {
          arrive_date: string | null
          batch_no: string | null
          category: string | null
          dataset_id: string | null
          filing_no: string | null
          id: number | null
          license: string | null
          quantity: string | null
          supplier: string | null
        }
        ComputedFields: never
        Insert: {
          arrive_date?: string | null
          batch_no?: string | null
          category?: string | null
          dataset_id?: string | null
          filing_no?: string | null
          id?: number | null
          license?: string | null
          quantity?: string | null
          supplier?: string | null
        }
        Update: {
          arrive_date?: string | null
          batch_no?: string | null
          category?: string | null
          dataset_id?: string | null
          filing_no?: string | null
          id?: number | null
          license?: string | null
          quantity?: string | null
          supplier?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_purchase_filing_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      approved_rec_retention: {
        Row: {
          dataset_id: string | null
          destroy_at: string | null
          dish: string | null
          id: number | null
          license: string | null
          meal: string | null
          sample_at: string | null
        }
        ComputedFields: never
        Insert: {
          dataset_id?: string | null
          destroy_at?: string | null
          dish?: string | null
          id?: number | null
          license?: string | null
          meal?: string | null
          sample_at?: string | null
        }
        Update: {
          dataset_id?: string | null
          destroy_at?: string | null
          dish?: string | null
          id?: number | null
          license?: string | null
          meal?: string | null
          sample_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_retention_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      approved_rec_swill: {
        Row: {
          collector: string | null
          dataset_id: string | null
          id: number | null
          license: string | null
          record_date: string | null
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          collector?: string | null
          dataset_id?: string | null
          id?: number | null
          license?: string | null
          record_date?: string | null
          weight_kg?: number | null
        }
        Update: {
          collector?: string | null
          dataset_id?: string | null
          id?: number | null
          license?: string | null
          record_date?: string | null
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_swill_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      approved_rec_temp_alert: {
        Row: {
          alert_at: string | null
          dataset_id: string | null
          duration_min: number | null
          handled: boolean | null
          handling: string | null
          id: number | null
          license: string | null
          reading: string | null
        }
        ComputedFields: never
        Insert: {
          alert_at?: string | null
          dataset_id?: string | null
          duration_min?: number | null
          handled?: boolean | null
          handling?: string | null
          id?: number | null
          license?: string | null
          reading?: string | null
        }
        Update: {
          alert_at?: string | null
          dataset_id?: string | null
          duration_min?: number | null
          handled?: boolean | null
          handling?: string | null
          id?: number | null
          license?: string | null
          reading?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_temp_alert_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      approved_rec_trace: {
        Row: {
          dataset_id: string | null
          food_name: string | null
          id: number | null
          license: string | null
          quantity: string | null
          record_date: string | null
        }
        ComputedFields: never
        Insert: {
          dataset_id?: string | null
          food_name?: string | null
          id?: number | null
          license?: string | null
          quantity?: string | null
          record_date?: string | null
        }
        Update: {
          dataset_id?: string | null
          food_name?: string | null
          id?: number | null
          license?: string | null
          quantity?: string | null
          record_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_trace_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      approved_rec_znm_promise: {
        Row: {
          batch_no: string | null
          category: string | null
          dataset_id: string | null
          id: number | null
          license: string | null
          subject: string | null
          valid_from: string | null
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          batch_no?: string | null
          category?: string | null
          dataset_id?: string | null
          id?: number | null
          license?: string | null
          subject?: string | null
          valid_from?: string | null
          valid_to?: string | null
        }
        Update: {
          batch_no?: string | null
          category?: string | null
          dataset_id?: string | null
          id?: number | null
          license?: string | null
          subject?: string | null
          valid_from?: string | null
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rec_znm_promise_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      list_months: { Args: Record<PropertyKey, never>; Returns: string[] }
      recompute_metrics: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      recompute_metrics_hours: {
        Args: { p_hours?: number }
        Returns: undefined
      }
      recompute_reconcile: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "reviewer"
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
      app_role: ["admin", "reviewer"],
    },
  },
} as const
