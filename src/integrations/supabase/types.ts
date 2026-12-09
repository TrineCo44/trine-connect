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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      account_deletion_archive: {
        Row: {
          archived_at: string
          contracts: NonNullable<Json>
          contract_invoices: NonNullable<Json>
          id: string
          invoices: NonNullable<Json>
          milestones: NonNullable<Json>
          original_user_id: string
          payment_jobs: NonNullable<Json>
          payment_milestones: NonNullable<Json>
          payment_transactions: NonNullable<Json>
          paymob_topups: NonNullable<Json>
          transactions: NonNullable<Json>
          wallets: NonNullable<Json>
          withdrawals: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          archived_at?: string
          contracts?: NonNullable<Json>
          contract_invoices?: NonNullable<Json>
          id?: string
          invoices?: NonNullable<Json>
          milestones?: NonNullable<Json>
          original_user_id: string
          payment_jobs?: NonNullable<Json>
          payment_milestones?: NonNullable<Json>
          payment_transactions?: NonNullable<Json>
          paymob_topups?: NonNullable<Json>
          transactions?: NonNullable<Json>
          wallets?: NonNullable<Json>
          withdrawals?: NonNullable<Json>
        }
        Update: {
          archived_at?: string
          contracts?: NonNullable<Json>
          contract_invoices?: NonNullable<Json>
          id?: string
          invoices?: NonNullable<Json>
          milestones?: NonNullable<Json>
          original_user_id?: string
          payment_jobs?: NonNullable<Json>
          payment_milestones?: NonNullable<Json>
          payment_transactions?: NonNullable<Json>
          paymob_topups?: NonNullable<Json>
          transactions?: NonNullable<Json>
          wallets?: NonNullable<Json>
          withdrawals?: NonNullable<Json>
        }
        Relationships: []
      }
      contract_cancellation_requests: {
        Row: {
          contract_id: string
          created_at: string
          id: string
          reason: string | null
          requested_by: string
          responded_at: string | null
          responded_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          id?: string
          reason?: string | null
          requested_by: string
          responded_at?: string | null
          responded_by?: string | null
          status?: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          id?: string
          reason?: string | null
          requested_by?: string
          responded_at?: string | null
          responded_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_cancellation_requests_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: true
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          client_id: string
          completed_at: string | null
          created_at: string
          currency: Database["public"]["Enums"]["currency_code"]
          freelancer_id: string
          id: string
          job_id: string
          proposal_id: string | null
          status: Database["public"]["Enums"]["contract_status"]
          terms: string | null
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          completed_at?: string | null
          created_at?: string
          currency?: Database["public"]["Enums"]["currency_code"]
          freelancer_id: string
          id?: string
          job_id: string
          proposal_id?: string | null
          status?: Database["public"]["Enums"]["contract_status"]
          terms?: string | null
          total_amount: number
          updated_at?: string
        }
        Update: {
          client_id?: string
          completed_at?: string | null
          created_at?: string
          currency?: Database["public"]["Enums"]["currency_code"]
          freelancer_id?: string
          id?: string
          job_id?: string
          proposal_id?: string | null
          status?: Database["public"]["Enums"]["contract_status"]
          terms?: string | null
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contracts_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      disputes: {
        Row: {
          created_at: string
          id: string
          milestone_id: string
          opened_by: string
          reason: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: Database["public"]["Enums"]["dispute_status"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          milestone_id: string
          opened_by: string
          reason: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["dispute_status"]
        }
        Update: {
          created_at?: string
          id?: string
          milestone_id?: string
          opened_by?: string
          reason?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["dispute_status"]
        }
        Relationships: [
          {
            foreignKeyName: "disputes_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "milestones"
            referencedColumns: ["id"]
          },
        ]
      }
      flagged_messages: {
        Row: {
          admin_note: string | null
          created_at: string
          id: string
          message_id: string
          reasons: string[]
          reviewed_at: string | null
          sender_id: string
          status: string
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          created_at?: string
          id?: string
          message_id: string
          reasons?: string[]
          reviewed_at?: string | null
          sender_id: string
          status?: string
          thread_id: string
        }
        Update: {
          admin_note?: string | null
          created_at?: string
          id?: string
          message_id?: string
          reasons?: string[]
          reviewed_at?: string | null
          sender_id?: string
          status?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flagged_messages_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      freelancer_profiles: {
        Row: {
          bio: string | null
          completed_contracts: number
          created_at: string
          hourly_rate: number | null
          hourly_rate_currency: Database["public"]["Enums"]["currency_code"]
          languages: string[]
          portfolio_urls: string[]
          rating_avg: number
          rating_count: number
          skills: string[]
          updated_at: string
          user_id: string
          years_experience: number | null
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          completed_contracts?: number
          created_at?: string
          hourly_rate?: number | null
          hourly_rate_currency?: Database["public"]["Enums"]["currency_code"]
          languages?: string[]
          portfolio_urls?: string[]
          rating_avg?: number
          rating_count?: number
          skills?: string[]
          updated_at?: string
          user_id: string
          years_experience?: number | null
        }
        Update: {
          bio?: string | null
          completed_contracts?: number
          created_at?: string
          hourly_rate?: number | null
          hourly_rate_currency?: Database["public"]["Enums"]["currency_code"]
          languages?: string[]
          portfolio_urls?: string[]
          rating_avg?: number
          rating_count?: number
          skills?: string[]
          updated_at?: string
          user_id?: string
          years_experience?: number | null
        }
        Relationships: []
      }
      contract_invoices: {
        Row: {
          client_id: string
          client_name: string | null
          commission_amount: number
          contract_id: string
          created_at: string
          currency: string
          freelancer_id: string | null
          freelancer_name: string | null
          gross_amount: number
          id: string
          invoice_number: string
          issued_at: string
          job_id: string
          job_title: string
          milestone_id: string
          milestone_title: string
          net_amount: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          client_name?: string | null
          commission_amount?: number
          contract_id: string
          created_at?: string
          currency: string
          freelancer_id?: string | null
          freelancer_name?: string | null
          gross_amount: number
          id?: string
          invoice_number: string
          issued_at?: string
          job_id: string
          job_title: string
          milestone_id: string
          milestone_title: string
          net_amount: number
        }
        Update: {
          client_id?: string
          client_name?: string | null
          commission_amount?: number
          contract_id?: string
          created_at?: string
          currency?: string
          freelancer_id?: string | null
          freelancer_name?: string | null
          gross_amount?: number
          id?: string
          invoice_number?: string
          issued_at?: string
          job_id?: string
          job_title?: string
          milestone_id?: string
          milestone_title?: string
          net_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "contract_invoices_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_invoices_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_invoices_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: true
            referencedRelation: "milestones"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          client_id: string
          client_name: string | null
          commission_amount: number
          created_at: string
          currency: string
          freelancer_id: string | null
          freelancer_name: string | null
          gross_amount: number
          id: string
          invoice_number: string
          issued_at: string
          job_id: string
          job_title: string
          milestone_id: string
          milestone_title: string
          net_amount: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          client_name?: string | null
          commission_amount: number
          created_at?: string
          currency?: string
          freelancer_id?: string | null
          freelancer_name?: string | null
          gross_amount: number
          id?: string
          invoice_number: string
          issued_at?: string
          job_id: string
          job_title: string
          milestone_id: string
          milestone_title: string
          net_amount: number
        }
        Update: {
          client_id?: string
          client_name?: string | null
          commission_amount?: number
          created_at?: string
          currency?: string
          freelancer_id?: string | null
          freelancer_name?: string | null
          gross_amount?: number
          id?: string
          invoice_number?: string
          issued_at?: string
          job_id?: string
          job_title?: string
          milestone_id?: string
          milestone_title?: string
          net_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoices_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "payment_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: true
            referencedRelation: "payment_milestones"
            referencedColumns: ["id"]
          },
        ]
      }
      job_invitations: {
        Row: {
          amount: number | null
          client_id: string
          contract_id: string | null
          created_at: string
          currency: string
          delivery_days: number | null
          freelancer_id: string
          id: string
          job_id: string | null
          kind: string
          message: string | null
          responded_at: string | null
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          client_id: string
          contract_id?: string | null
          created_at?: string
          currency?: string
          delivery_days?: number | null
          freelancer_id: string
          id?: string
          job_id?: string | null
          kind?: string
          message?: string | null
          responded_at?: string | null
          status?: string
          title: string
        }
        Update: {
          amount?: number | null
          client_id?: string
          contract_id?: string | null
          created_at?: string
          currency?: string
          delivery_days?: number | null
          freelancer_id?: string
          id?: string
          job_id?: string | null
          kind?: string
          message?: string | null
          responded_at?: string | null
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_invitations_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_invitations_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      jobs: {
        Row: {
          budget_max: number | null
          budget_min: number | null
          budget_type: Database["public"]["Enums"]["budget_type"]
          category: string
          client_id: string
          company_description: string | null
          company_name: string | null
          company_size: string | null
          company_website: string | null
          created_at: string
          currency: Database["public"]["Enums"]["currency_code"]
          deadline: string | null
          description: string
          id: string
          proposal_count: number
          skills_required: string[]
          status: Database["public"]["Enums"]["job_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          budget_max?: number | null
          budget_min?: number | null
          budget_type?: Database["public"]["Enums"]["budget_type"]
          category: string
          client_id: string
          company_description?: string | null
          company_name?: string | null
          company_size?: string | null
          company_website?: string | null
          created_at?: string
          currency?: Database["public"]["Enums"]["currency_code"]
          deadline?: string | null
          description: string
          id?: string
          proposal_count?: number
          skills_required?: string[]
          status?: Database["public"]["Enums"]["job_status"]
          title: string
          updated_at?: string
        }
        Update: {
          budget_max?: number | null
          budget_min?: number | null
          budget_type?: Database["public"]["Enums"]["budget_type"]
          category?: string
          client_id?: string
          company_description?: string | null
          company_name?: string | null
          company_size?: string | null
          company_website?: string | null
          created_at?: string
          currency?: Database["public"]["Enums"]["currency_code"]
          deadline?: string | null
          description?: string
          id?: string
          proposal_count?: number
          skills_required?: string[]
          status?: Database["public"]["Enums"]["job_status"]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      message_threads: {
        Row: {
          client_id: string
          client_last_read_at: string
          contract_id: string | null
          created_at: string
          freelancer_id: string
          freelancer_last_read_at: string
          id: string
          job_id: string | null
          last_message_at: string
          last_message_preview: string | null
          last_message_sender_id: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          client_last_read_at?: string
          contract_id?: string | null
          created_at?: string
          freelancer_id: string
          freelancer_last_read_at?: string
          id?: string
          job_id?: string | null
          last_message_at?: string
          last_message_preview?: string | null
          last_message_sender_id?: string | null
        }
        Update: {
          client_id?: string
          client_last_read_at?: string
          contract_id?: string | null
          created_at?: string
          freelancer_id?: string
          freelancer_last_read_at?: string
          id?: string
          job_id?: string | null
          last_message_at?: string
          last_message_preview?: string | null
          last_message_sender_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "message_threads_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_threads_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          attachment_name: string | null
          attachment_size: number | null
          attachment_type: string | null
          attachment_url: string | null
          body: string
          created_at: string
          id: string
          sender_id: string
          thread_id: string
          view_once: boolean
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          attachment_size?: number | null
          attachment_type?: string | null
          attachment_url?: string | null
          body: string
          created_at?: string
          id?: string
          sender_id: string
          thread_id: string
          view_once?: boolean
          viewed_at?: string | null
        }
        Update: {
          attachment_name?: string | null
          attachment_size?: number | null
          attachment_type?: string | null
          attachment_url?: string | null
          body?: string
          created_at?: string
          id?: string
          sender_id?: string
          thread_id?: string
          view_once?: boolean
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "message_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      milestone_submissions: {
        Row: {
          client_feedback: string | null
          created_at: string
          files: NonNullable<Json>
          freelancer_id: string
          id: string
          links: string[]
          milestone_id: string
          note: string | null
          reviewed_at: string | null
          round: number
          status: string
        }
        ComputedFields: never
        Insert: {
          client_feedback?: string | null
          created_at?: string
          files?: NonNullable<Json>
          freelancer_id: string
          id?: string
          links?: string[]
          milestone_id: string
          note?: string | null
          reviewed_at?: string | null
          round?: number
          status?: string
        }
        Update: {
          client_feedback?: string | null
          created_at?: string
          files?: NonNullable<Json>
          freelancer_id?: string
          id?: string
          links?: string[]
          milestone_id?: string
          note?: string | null
          reviewed_at?: string | null
          round?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "milestone_submissions_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "milestones"
            referencedColumns: ["id"]
          },
        ]
      }
      milestones: {
        Row: {
          amount: number
          approved_at: string | null
          contract_id: string
          created_at: string
          currency: Database["public"]["Enums"]["currency_code"]
          description: string | null
          due_date: string | null
          id: string
          position: number
          released_at: string | null
          revision_count: number
          status: Database["public"]["Enums"]["milestone_status"]
          submission_note: string | null
          submitted_at: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          approved_at?: string | null
          contract_id: string
          created_at?: string
          currency?: Database["public"]["Enums"]["currency_code"]
          description?: string | null
          due_date?: string | null
          id?: string
          position?: number
          released_at?: string | null
          revision_count?: number
          status?: Database["public"]["Enums"]["milestone_status"]
          submission_note?: string | null
          submitted_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          amount?: number
          approved_at?: string | null
          contract_id?: string
          created_at?: string
          currency?: Database["public"]["Enums"]["currency_code"]
          description?: string | null
          due_date?: string | null
          id?: string
          position?: number
          released_at?: string | null
          revision_count?: number
          status?: Database["public"]["Enums"]["milestone_status"]
          submission_note?: string | null
          submitted_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "milestones_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["notification_kind"]
          link: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["notification_kind"]
          link?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["notification_kind"]
          link?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      payment_jobs: {
        Row: {
          client_id: string
          created_at: string
          currency: string
          description: string | null
          freelancer_id: string | null
          id: string
          status: Database["public"]["Enums"]["pjob_status"]
          title: string
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          currency?: string
          description?: string | null
          freelancer_id?: string | null
          id?: string
          status?: Database["public"]["Enums"]["pjob_status"]
          title: string
          total_amount?: number
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          currency?: string
          description?: string | null
          freelancer_id?: string | null
          id?: string
          status?: Database["public"]["Enums"]["pjob_status"]
          title?: string
          total_amount?: number
          updated_at?: string
        }
        Relationships: []
      }
      payment_milestones: {
        Row: {
          amount: number
          approved_at: string | null
          created_at: string
          delivered_at: string | null
          dispute_category: string | null
          dispute_flag: boolean
          dispute_raised_at: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          dispute_resolution_note: string | null
          dispute_resolved_at: string | null
          dispute_resolved_in_favor: string | null
          due_date: string | null
          funded_at: string | null
          id: string
          job_id: string
          position: number
          released_at: string | null
          stage: Database["public"]["Enums"]["pmilestone_stage"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          approved_at?: string | null
          created_at?: string
          delivered_at?: string | null
          dispute_category?: string | null
          dispute_flag?: boolean
          dispute_raised_at?: string | null
          dispute_raised_by?: string | null
          dispute_reason?: string | null
          dispute_resolution_note?: string | null
          dispute_resolved_at?: string | null
          dispute_resolved_in_favor?: string | null
          due_date?: string | null
          funded_at?: string | null
          id?: string
          job_id: string
          position?: number
          released_at?: string | null
          stage?: Database["public"]["Enums"]["pmilestone_stage"]
          title: string
          updated_at?: string
        }
        Update: {
          amount?: number
          approved_at?: string | null
          created_at?: string
          delivered_at?: string | null
          dispute_category?: string | null
          dispute_flag?: boolean
          dispute_raised_at?: string | null
          dispute_raised_by?: string | null
          dispute_reason?: string | null
          dispute_resolution_note?: string | null
          dispute_resolved_at?: string | null
          dispute_resolved_in_favor?: string | null
          due_date?: string | null
          funded_at?: string | null
          id?: string
          job_id?: string
          position?: number
          released_at?: string | null
          stage?: Database["public"]["Enums"]["pmilestone_stage"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_milestones_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "payment_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_transactions: {
        Row: {
          amount: number
          confirmed_at: string
          confirmed_by: string | null
          created_at: string
          currency: string
          direction: Database["public"]["Enums"]["ptx_direction"]
          id: string
          kind: string
          milestone_id: string
          wallet_reference: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          confirmed_at?: string
          confirmed_by?: string | null
          created_at?: string
          currency?: string
          direction: Database["public"]["Enums"]["ptx_direction"]
          id?: string
          kind?: string
          milestone_id: string
          wallet_reference?: string | null
        }
        Update: {
          amount?: number
          confirmed_at?: string
          confirmed_by?: string | null
          created_at?: string
          currency?: string
          direction?: Database["public"]["Enums"]["ptx_direction"]
          id?: string
          kind?: string
          milestone_id?: string
          wallet_reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_transactions_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "payment_milestones"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_methods: {
        Row: {
          account_identifier: string
          bank_name: string | null
          country: string | null
          created_at: string
          holder_name: string | null
          id: string
          is_default: boolean
          method_type: Database["public"]["Enums"]["payout_method_type"]
          nickname: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_identifier: string
          bank_name?: string | null
          country?: string | null
          created_at?: string
          holder_name?: string | null
          id?: string
          is_default?: boolean
          method_type: Database["public"]["Enums"]["payout_method_type"]
          nickname?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_identifier?: string
          bank_name?: string | null
          country?: string | null
          created_at?: string
          holder_name?: string | null
          id?: string
          is_default?: boolean
          method_type?: Database["public"]["Enums"]["payout_method_type"]
          nickname?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      portfolio_items: {
        Row: {
          created_at: string
          description: string | null
          freelancer_id: string
          id: string
          image_url: string | null
          position: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          freelancer_id: string
          id?: string
          image_url?: string | null
          position?: number
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          freelancer_id?: string
          id?: string
          image_url?: string | null
          position?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          account_frozen: boolean
          account_hidden: boolean
          avatar_url: string | null
          company_description: string | null
          company_name: string | null
          company_size: string | null
          company_website: string | null
          country: string | null
          cover_url: string | null
          created_at: string
          display_name: string
          gender: string | null
          headline: string | null
          id: string
          id_verified: boolean
          language: string
          rating_avg: number
          rating_count: number
          referral_code: string | null
          trust_score: number
          updated_at: string
          verification: Database["public"]["Enums"]["verification_status"]
          wallet_number: string | null
        }
        ComputedFields: never
        Insert: {
          account_frozen?: boolean
          account_hidden?: boolean
          avatar_url?: string | null
          company_description?: string | null
          company_name?: string | null
          company_size?: string | null
          company_website?: string | null
          country?: string | null
          cover_url?: string | null
          created_at?: string
          display_name: string
          gender?: string | null
          headline?: string | null
          id: string
          id_verified?: boolean
          language?: string
          rating_avg?: number
          rating_count?: number
          referral_code?: string | null
          trust_score?: number
          updated_at?: string
          verification?: Database["public"]["Enums"]["verification_status"]
          wallet_number?: string | null
        }
        Update: {
          account_frozen?: boolean
          account_hidden?: boolean
          avatar_url?: string | null
          company_description?: string | null
          company_name?: string | null
          company_size?: string | null
          company_website?: string | null
          country?: string | null
          cover_url?: string | null
          created_at?: string
          display_name?: string
          gender?: string | null
          headline?: string | null
          id?: string
          id_verified?: boolean
          language?: string
          rating_avg?: number
          rating_count?: number
          referral_code?: string | null
          trust_score?: number
          updated_at?: string
          verification?: Database["public"]["Enums"]["verification_status"]
          wallet_number?: string | null
        }
        Relationships: []
      }
      proposals: {
        Row: {
          bid_amount: number
          cover_letter: string
          created_at: string
          currency: Database["public"]["Enums"]["currency_code"]
          delivery_days: number
          freelancer_id: string
          id: string
          job_id: string
          status: Database["public"]["Enums"]["proposal_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bid_amount: number
          cover_letter: string
          created_at?: string
          currency?: Database["public"]["Enums"]["currency_code"]
          delivery_days: number
          freelancer_id: string
          id?: string
          job_id: string
          status?: Database["public"]["Enums"]["proposal_status"]
          updated_at?: string
        }
        Update: {
          bid_amount?: number
          cover_letter?: string
          created_at?: string
          currency?: Database["public"]["Enums"]["currency_code"]
          delivery_days?: number
          freelancer_id?: string
          id?: string
          job_id?: string
          status?: Database["public"]["Enums"]["proposal_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposals_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          code_used: string
          created_at: string
          id: string
          referred_user_id: string
          referrer_id: string
          reward_amount: number
          reward_currency: string
          rewarded_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          code_used: string
          created_at?: string
          id?: string
          referred_user_id: string
          referrer_id: string
          reward_amount?: number
          reward_currency?: string
          rewarded_at?: string | null
          status?: string
        }
        Update: {
          code_used?: string
          created_at?: string
          id?: string
          referred_user_id?: string
          referrer_id?: string
          reward_amount?: number
          reward_currency?: string
          rewarded_at?: string | null
          status?: string
        }
        Relationships: []
      }
      reports: {
        Row: {
          admin_note: string | null
          created_at: string
          id: string
          note: string | null
          reason: string
          reported_job_id: string | null
          reported_user_id: string | null
          reporter_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["report_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          created_at?: string
          id?: string
          note?: string | null
          reason: string
          reported_job_id?: string | null
          reported_user_id?: string | null
          reporter_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          updated_at?: string
        }
        Update: {
          admin_note?: string | null
          created_at?: string
          id?: string
          note?: string | null
          reason?: string
          reported_job_id?: string | null
          reported_user_id?: string | null
          reporter_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_reported_job_id_fkey"
            columns: ["reported_job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          comment: string | null
          contract_id: string
          created_at: string
          id: string
          rating: number
          reviewee_id: string
          reviewer_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          contract_id: string
          created_at?: string
          id?: string
          rating: number
          reviewee_id: string
          reviewer_id: string
        }
        Update: {
          comment?: string | null
          contract_id?: string
          created_at?: string
          id?: string
          rating?: number
          reviewee_id?: string
          reviewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_jobs: {
        Row: {
          created_at: string
          id: string
          job_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          job_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          job_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_jobs_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_freelancers: {
        Row: {
          created_at: string
          freelancer_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          freelancer_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          freelancer_id?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount: number
          contract_id: string | null
          created_at: string
          currency: Database["public"]["Enums"]["currency_code"]
          id: string
          kind: Database["public"]["Enums"]["transaction_kind"]
          milestone_id: string | null
          note: string | null
          payment_method: string | null
          reference: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          contract_id?: string | null
          created_at?: string
          currency: Database["public"]["Enums"]["currency_code"]
          id?: string
          kind: Database["public"]["Enums"]["transaction_kind"]
          milestone_id?: string | null
          note?: string | null
          payment_method?: string | null
          reference?: string | null
          user_id?: string | null
        }
        Update: {
          amount?: number
          contract_id?: string | null
          created_at?: string
          currency?: Database["public"]["Enums"]["currency_code"]
          id?: string
          kind?: Database["public"]["Enums"]["transaction_kind"]
          milestone_id?: string | null
          note?: string | null
          payment_method?: string | null
          reference?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transactions_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "milestones"
            referencedColumns: ["id"]
          },
        ]
      }
      trine_ai_credit_usage: {
        Row: {
          credits_used: number
          month_start: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          credits_used?: number
          month_start: string
          updated_at?: string
          user_id: string
        }
        Update: {
          credits_used?: number
          month_start?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      trine_ai_plans: {
        Row: {
          display_name: string
          enabled: boolean
          monthly_credits: number
          monthly_price_cents: number
          plan_key: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          display_name: string
          enabled?: boolean
          monthly_credits: number
          monthly_price_cents?: number
          plan_key: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          display_name?: string
          enabled?: boolean
          monthly_credits?: number
          monthly_price_cents?: number
          plan_key?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      trine_ai_settings: {
        Row: {
          enabled: boolean
          global_instructions: string
          id: boolean
          max_output_tokens: number
          mode_costs: NonNullable<Json>
          model: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          global_instructions?: string
          id?: boolean
          max_output_tokens?: number
          mode_costs?: NonNullable<Json>
          model?: string
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          global_instructions?: string
          id?: boolean
          max_output_tokens?: number
          mode_costs?: NonNullable<Json>
          model?: string
          updated_at?: string
        }
        Relationships: []
      }
      trine_ai_subscriptions: {
        Row: {
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          plan_key: string
          provider: string | null
          provider_customer_id: string | null
          provider_subscription_id: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          plan_key: string
          provider?: string | null
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          status: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          plan_key?: string
          provider?: string | null
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trine_ai_subscriptions_plan_key_fkey"
            columns: ["plan_key"]
            isOneToOne: false
            referencedRelation: "trine_ai_plans"
            referencedColumns: ["plan_key"]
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
      wallets: {
        Row: {
          available: number
          currency: Database["public"]["Enums"]["currency_code"]
          in_escrow: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          available?: number
          currency: Database["public"]["Enums"]["currency_code"]
          in_escrow?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          available?: number
          currency?: Database["public"]["Enums"]["currency_code"]
          in_escrow?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      withdrawal_requests: {
        Row: {
          account_identifier: string
          admin_note: string | null
          amount: number
          bank_name: string | null
          created_at: string
          currency: string
          fee_amount: number
          holder_name: string | null
          id: string
          method_type: Database["public"]["Enums"]["payout_method_type"]
          processed_at: string | null
          processed_by: string | null
          reference: string | null
          requested_at: string
          status: Database["public"]["Enums"]["withdrawal_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_identifier: string
          admin_note?: string | null
          amount: number
          bank_name?: string | null
          created_at?: string
          currency?: string
          fee_amount?: number
          holder_name?: string | null
          id?: string
          method_type: Database["public"]["Enums"]["payout_method_type"]
          processed_at?: string | null
          processed_by?: string | null
          reference?: string | null
          requested_at?: string
          status?: Database["public"]["Enums"]["withdrawal_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          account_identifier?: string
          admin_note?: string | null
          amount?: number
          bank_name?: string | null
          created_at?: string
          currency?: string
          fee_amount?: number
          holder_name?: string | null
          id?: string
          method_type?: Database["public"]["Enums"]["payout_method_type"]
          processed_at?: string | null
          processed_by?: string | null
          reference?: string | null
          requested_at?: string
          status?: Database["public"]["Enums"]["withdrawal_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_proposal: { Args: { _proposal_id: string }; Returns: string }
      adjust_trust_score: {
        Args: { _delta: number; _user_id: string }
        Returns: undefined
      }
      admin_update_withdrawal: {
        Args: {
          _admin_note?: string
          _status: Database["public"]["Enums"]["withdrawal_status"]
          _withdrawal_id: string
        }
        Returns: undefined
      }
      complete_mutual_contract_cancellation: {
        Args: { _actor_id: string; _cancellation_id: string }
        Returns: number
      }
      consume_trine_ai_credits: { Args: { p_credits: number }; Returns: Json }
      fund_milestone_from_wallet: {
        Args: { _milestone_id: string }
        Returns: { client_fee: number; escrow_amount: number; total_charge: number }[]
      }
      approve_milestone_release: {
        Args: { _milestone_id: string }
        Returns: number
      }
      submit_milestone_work: {
        Args: { _files?: Json; _links?: string[]; _milestone_id: string; _note: string }
        Returns: string
      }
      request_milestone_changes: {
        Args: { _feedback: string; _milestone_id: string }
        Returns: boolean
      }
      respond_invitation: {
        Args: { _accept: boolean; _invitation_id: string }
        Returns: { contract_id: string | null; job_id: string | null }[]
      }
      get_freelancer_fee_rate: { Args: { _user_id: string }; Returns: number }
      get_trine_ai_admin_config: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_trine_ai_runtime_config: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_trine_ai_usage: { Args: Record<PropertyKey, never>; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      open_milestone_dispute: {
        Args: { _milestone_id: string; _reason: string }
        Returns: string
      }
      notify_user: {
        Args: {
          _body: string
          _kind: Database["public"]["Enums"]["notification_kind"]
          _link: string
          _title: string
          _user_id: string
        }
        Returns: undefined
      }
      refund_trine_ai_credits: {
        Args: { p_credits: number }
        Returns: undefined
      }
      request_withdrawal: {
        Args: { _amount: number; _idempotency_key: string; _payout_method_id: string }
        Returns: {
          fee: number
          requested_amount: number
          withdrawal_id: string
          withdrawal_reference: string
        }[]
      }
      update_trine_ai_admin_config: {
        Args: { p_plans: Json; p_settings: Json }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "client" | "freelancer"
      budget_type: "fixed" | "hourly" | "milestone"
      contract_status: "active" | "completed" | "cancelled" | "disputed"
      currency_code: "EGP" | "USD" | "AED" | "SAR" | "KES" | "NGN"
      dispute_status:
        | "open"
        | "resolved_release"
        | "resolved_refund"
        | "resolved_split"
      job_status: "open" | "in_progress" | "completed" | "closed" | "cancelled"
      milestone_status:
        | "pending"
        | "funded"
        | "submitted"
        | "approved"
        | "released"
        | "disputed"
        | "refunded"
      notification_kind:
        | "message"
        | "proposal_received"
        | "proposal_accepted"
        | "proposal_declined"
        | "milestone_funded"
        | "milestone_delivered"
        | "milestone_released"
        | "dispute_opened"
        | "dispute_resolved"
        | "withdrawal_update"
        | "review_received"
        | "system"
      payout_method_type:
        | "vodafone_cash"
        | "instapay"
        | "we_pay"
        | "fawry"
        | "bank_account"
        | "card"
        | "paypal"
        | "payoneer"
      pjob_status:
        | "open"
        | "in_progress"
        | "completed"
        | "disputed"
        | "cancelled"
      pmilestone_stage:
        | "pending"
        | "funded"
        | "delivered"
        | "approved"
        | "released"
      proposal_status:
        | "pending"
        | "shortlisted"
        | "accepted"
        | "declined"
        | "withdrawn"
      ptx_direction: "deposit" | "payout"
      report_status: "open" | "reviewed" | "dismissed"
      transaction_kind:
        | "escrow_fund"
        | "escrow_release"
        | "escrow_refund"
        | "commission_client"
        | "commission_freelancer"
        | "payout"
        | "deposit"
      verification_status: "unverified" | "pending" | "verified" | "rejected"
      withdrawal_status: "pending" | "processing" | "completed" | "rejected"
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
      app_role: ["admin", "client", "freelancer"],
      budget_type: ["fixed", "hourly", "milestone"],
      contract_status: ["active", "completed", "cancelled", "disputed"],
      currency_code: ["EGP", "USD", "AED", "SAR", "KES", "NGN"],
      dispute_status: [
        "open",
        "resolved_release",
        "resolved_refund",
        "resolved_split",
      ],
      job_status: ["open", "in_progress", "completed", "closed", "cancelled"],
      milestone_status: [
        "pending",
        "funded",
        "submitted",
        "approved",
        "released",
        "disputed",
        "refunded",
      ],
      notification_kind: [
        "message",
        "proposal_received",
        "proposal_accepted",
        "proposal_declined",
        "milestone_funded",
        "milestone_delivered",
        "milestone_released",
        "dispute_opened",
        "dispute_resolved",
        "withdrawal_update",
        "review_received",
        "system",
      ],
      payout_method_type: [
        "vodafone_cash",
        "instapay",
        "we_pay",
        "fawry",
        "bank_account",
        "card",
        "paypal",
        "payoneer",
      ],
      pjob_status: [
        "open",
        "in_progress",
        "completed",
        "disputed",
        "cancelled",
      ],
      pmilestone_stage: [
        "pending",
        "funded",
        "delivered",
        "approved",
        "released",
      ],
      proposal_status: [
        "pending",
        "shortlisted",
        "accepted",
        "declined",
        "withdrawn",
      ],
      ptx_direction: ["deposit", "payout"],
      report_status: ["open", "reviewed", "dismissed"],
      transaction_kind: [
        "escrow_fund",
        "escrow_release",
        "escrow_refund",
        "commission_client",
        "commission_freelancer",
        "payout",
        "deposit",
      ],
      verification_status: ["unverified", "pending", "verified", "rejected"],
      withdrawal_status: ["pending", "processing", "completed", "rejected"],
    },
  },
} as const
