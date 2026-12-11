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
      account_deletion_archive: {
        Row: {
          archived_at: string
          contract_invoices: NonNullable<Json>
          contracts: NonNullable<Json>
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
          contract_invoices?: NonNullable<Json>
          contracts?: NonNullable<Json>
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
          contract_invoices?: NonNullable<Json>
          contracts?: NonNullable<Json>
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
      contest_submissions: {
        Row: {
          contest_id: string
          created_at: string
          description: string
          freelancer_id: string
          id: string
          status: string
          title: string
          work_url: string
        }
        ComputedFields: never
        Insert: {
          contest_id: string
          created_at?: string
          description: string
          freelancer_id: string
          id?: string
          status?: string
          title: string
          work_url: string
        }
        Update: {
          contest_id?: string
          created_at?: string
          description?: string
          freelancer_id?: string
          id?: string
          status?: string
          title?: string
          work_url?: string
        }
        Relationships: [
          {
            foreignKeyName: "contest_submissions_contest_id_fkey"
            columns: ["contest_id"]
            isOneToOne: false
            referencedRelation: "design_contests"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_cancellation_requests: {
        Row: {
          contract_id: string
          created_at: string
          id: string
          reason: string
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
          reason: string
          requested_by: string
          responded_at?: string | null
          responded_by?: string | null
          status?: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          id?: string
          reason?: string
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
      design_contests: {
        Row: {
          brief: string
          category: string
          client_id: string
          created_at: string
          currency: Database["public"]["Enums"]["currency_code"]
          deadline: string
          id: string
          prize_amount: number
          status: string
          title: string
          updated_at: string
          winner_submission_id: string | null
        }
        ComputedFields: never
        Insert: {
          brief: string
          category: string
          client_id: string
          created_at?: string
          currency?: Database["public"]["Enums"]["currency_code"]
          deadline: string
          id?: string
          prize_amount: number
          status?: string
          title: string
          updated_at?: string
          winner_submission_id?: string | null
        }
        Update: {
          brief?: string
          category?: string
          client_id?: string
          created_at?: string
          currency?: Database["public"]["Enums"]["currency_code"]
          deadline?: string
          id?: string
          prize_amount?: number
          status?: string
          title?: string
          updated_at?: string
          winner_submission_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "design_contests_winner_submission_fk"
            columns: ["winner_submission_id"]
            isOneToOne: false
            referencedRelation: "contest_submissions"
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
      email_outbox: {
        Row: {
          attempts: number
          body: string | null
          created_at: string
          id: number
          last_error: string | null
          link: string | null
          next_attempt_at: string
          notification_id: string
          sent_at: string | null
          status: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          body?: string | null
          created_at?: string
          id?: never
          last_error?: string | null
          link?: string | null
          next_attempt_at?: string
          notification_id: string
          sent_at?: string | null
          status?: string
          title: string
          user_id: string
        }
        Update: {
          attempts?: number
          body?: string | null
          created_at?: string
          id?: never
          last_error?: string | null
          link?: string | null
          next_attempt_at?: string
          notification_id?: string
          sent_at?: string | null
          status?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_outbox_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: true
            referencedRelation: "notifications"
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
          reviewed_by: string | null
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
          reasons: string[]
          reviewed_at?: string | null
          reviewed_by?: string | null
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
          reviewed_by?: string | null
          sender_id?: string
          status?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flagged_messages_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: true
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flagged_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "message_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      freelancer_gigs: {
        Row: {
          category: string
          created_at: string
          description: string
          freelancer_id: string
          id: string
          is_active: boolean
          packages: NonNullable<Json>
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          description: string
          freelancer_id: string
          id?: string
          is_active?: boolean
          packages: NonNullable<Json>
          title: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          freelancer_id?: string
          id?: string
          is_active?: boolean
          packages?: NonNullable<Json>
          title?: string
          updated_at?: string
        }
        Relationships: []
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
      gig_orders: {
        Row: {
          amount: number
          client_id: string
          contract_id: string
          created_at: string
          currency: Database["public"]["Enums"]["currency_code"]
          delivery_days: number
          freelancer_id: string
          gig_id: string
          id: string
          revisions: number
          status: string
          tier: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          client_id: string
          contract_id: string
          created_at?: string
          currency?: Database["public"]["Enums"]["currency_code"]
          delivery_days: number
          freelancer_id: string
          gig_id: string
          id?: string
          revisions?: number
          status?: string
          tier: string
        }
        Update: {
          amount?: number
          client_id?: string
          contract_id?: string
          created_at?: string
          currency?: Database["public"]["Enums"]["currency_code"]
          delivery_days?: number
          freelancer_id?: string
          gig_id?: string
          id?: string
          revisions?: number
          status?: string
          tier?: string
        }
        Relationships: [
          {
            foreignKeyName: "gig_orders_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: true
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gig_orders_gig_id_fkey"
            columns: ["gig_id"]
            isOneToOne: false
            referencedRelation: "freelancer_gigs"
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
          attachments: NonNullable<Json>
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
          attachments?: NonNullable<Json>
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
          attachments?: NonNullable<Json>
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
          auto_approve_at: string | null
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
          auto_approve_at?: string | null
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
          auto_approve_at?: string | null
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
      paymob_topups: {
        Row: {
          amount_egp_piasters: number
          amount_usd: number
          client_secret: string | null
          created_at: string
          id: string
          idempotency_key: string | null
          intention_started_at: string | null
          intention_token: string | null
          merchant_order_id: string
          paid_at: string | null
          payment_intent_id: string | null
          paymob_intention_id: string | null
          paymob_order_id: number | null
          paymob_transaction_id: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_egp_piasters: number
          amount_usd: number
          client_secret?: string | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          intention_started_at?: string | null
          intention_token?: string | null
          merchant_order_id: string
          paid_at?: string | null
          payment_intent_id?: string | null
          paymob_intention_id?: string | null
          paymob_order_id?: number | null
          paymob_transaction_id?: string | null
          status?: string
          user_id: string
        }
        Update: {
          amount_egp_piasters?: number
          amount_usd?: number
          client_secret?: string | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          intention_started_at?: string | null
          intention_token?: string | null
          merchant_order_id?: string
          paid_at?: string | null
          payment_intent_id?: string | null
          paymob_intention_id?: string | null
          paymob_order_id?: number | null
          paymob_transaction_id?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "paymob_topups_payment_intent_id_fkey"
            columns: ["payment_intent_id"]
            isOneToOne: false
            referencedRelation: "trine_payment_intents"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_methods: {
        Row: {
          account_identifier: string | null
          bank_name: string | null
          card_brand: string | null
          card_last4: string | null
          country: string | null
          created_at: string
          gateway_token: string | null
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
          account_identifier?: string | null
          bank_name?: string | null
          card_brand?: string | null
          card_last4?: string | null
          country?: string | null
          created_at?: string
          gateway_token?: string | null
          holder_name?: string | null
          id?: string
          is_default?: boolean
          method_type: Database["public"]["Enums"]["payout_method_type"]
          nickname?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_identifier?: string | null
          bank_name?: string | null
          card_brand?: string | null
          card_last4?: string | null
          country?: string | null
          created_at?: string
          gateway_token?: string | null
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
          age: number | null
          avatar_url: string | null
          company_description: string | null
          company_name: string | null
          company_size: string | null
          company_website: string | null
          country: string | null
          cover_url: string | null
          created_at: string
          display_name: string
          first_name: string | null
          gender: string | null
          headline: string | null
          id: string
          id_verified: boolean
          language: string
          last_name: string | null
          phone_number: string | null
          rating_avg: number
          rating_count: number
          referral_code: string | null
          state_region: string | null
          trust_score: number
          updated_at: string
          verification: Database["public"]["Enums"]["verification_status"]
          wallet_number: string | null
        }
        ComputedFields: never
        Insert: {
          account_frozen?: boolean
          account_hidden?: boolean
          age?: number | null
          avatar_url?: string | null
          company_description?: string | null
          company_name?: string | null
          company_size?: string | null
          company_website?: string | null
          country?: string | null
          cover_url?: string | null
          created_at?: string
          display_name: string
          first_name?: string | null
          gender?: string | null
          headline?: string | null
          id: string
          id_verified?: boolean
          language?: string
          last_name?: string | null
          phone_number?: string | null
          rating_avg?: number
          rating_count?: number
          referral_code?: string | null
          state_region?: string | null
          trust_score?: number
          updated_at?: string
          verification?: Database["public"]["Enums"]["verification_status"]
          wallet_number?: string | null
        }
        Update: {
          account_frozen?: boolean
          account_hidden?: boolean
          age?: number | null
          avatar_url?: string | null
          company_description?: string | null
          company_name?: string | null
          company_size?: string | null
          company_website?: string | null
          country?: string | null
          cover_url?: string | null
          created_at?: string
          display_name?: string
          first_name?: string | null
          gender?: string | null
          headline?: string | null
          id?: string
          id_verified?: boolean
          language?: string
          last_name?: string | null
          phone_number?: string | null
          rating_avg?: number
          rating_count?: number
          referral_code?: string | null
          state_region?: string | null
          trust_score?: number
          updated_at?: string
          verification?: Database["public"]["Enums"]["verification_status"]
          wallet_number?: string | null
        }
        Relationships: []
      }
      proposal_edit_history: {
        Row: {
          created_at: string
          freelancer_id: string
          id: string
          new_bid_amount: number
          new_cover_letter: string
          new_delivery_days: number
          previous_bid_amount: number
          previous_cover_letter: string
          previous_delivery_days: number
          proposal_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          freelancer_id: string
          id?: string
          new_bid_amount: number
          new_cover_letter: string
          new_delivery_days: number
          previous_bid_amount: number
          previous_cover_letter: string
          previous_delivery_days: number
          proposal_id: string
        }
        Update: {
          created_at?: string
          freelancer_id?: string
          id?: string
          new_bid_amount?: number
          new_cover_letter?: string
          new_delivery_days?: number
          previous_bid_amount?: number
          previous_cover_letter?: string
          previous_delivery_days?: number
          proposal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposal_edit_history_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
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
      trine_ledger_accounts: {
        Row: {
          account_code: string
          account_name: string
          account_type: string
          created_at: string
          currency: string
          id: string
          is_system: boolean
          owner_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_code: string
          account_name: string
          account_type: string
          created_at?: string
          currency: string
          id?: string
          is_system?: boolean
          owner_user_id?: string | null
        }
        Update: {
          account_code?: string
          account_name?: string
          account_type?: string
          created_at?: string
          currency?: string
          id?: string
          is_system?: boolean
          owner_user_id?: string | null
        }
        Relationships: []
      }
      trine_ledger_entries: {
        Row: {
          account_id: string
          created_at: string
          credit: number
          currency: string
          debit: number
          id: number
          journal_id: string
          memo: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          credit?: number
          currency: string
          debit?: number
          id?: never
          journal_id: string
          memo?: string | null
        }
        Update: {
          account_id?: string
          created_at?: string
          credit?: number
          currency?: string
          debit?: number
          id?: never
          journal_id?: string
          memo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trine_ledger_entries_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "trine_ledger_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trine_ledger_entries_journal_id_fkey"
            columns: ["journal_id"]
            isOneToOne: false
            referencedRelation: "trine_ledger_journals"
            referencedColumns: ["id"]
          },
        ]
      }
      trine_ledger_journals: {
        Row: {
          created_at: string
          created_by: string | null
          currency: string
          description: string | null
          id: string
          journal_reference: string
          payment_intent_id: string | null
          posted_at: string | null
          source_id: string | null
          source_type: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          currency: string
          description?: string | null
          id?: string
          journal_reference: string
          payment_intent_id?: string | null
          posted_at?: string | null
          source_id?: string | null
          source_type: string
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          id?: string
          journal_reference?: string
          payment_intent_id?: string | null
          posted_at?: string | null
          source_id?: string | null
          source_type?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "trine_ledger_journals_payment_intent_id_fkey"
            columns: ["payment_intent_id"]
            isOneToOne: false
            referencedRelation: "trine_payment_intents"
            referencedColumns: ["id"]
          },
        ]
      }
      trine_payment_events: {
        Row: {
          event_type: string
          id: string
          payload: NonNullable<Json>
          payment_intent_id: string | null
          processed_at: string | null
          processing_error: string | null
          processing_status: string
          provider_code: string
          provider_event_id: string
          received_at: string
          signature_verified: boolean
        }
        ComputedFields: never
        Insert: {
          event_type: string
          id?: string
          payload?: NonNullable<Json>
          payment_intent_id?: string | null
          processed_at?: string | null
          processing_error?: string | null
          processing_status?: string
          provider_code: string
          provider_event_id: string
          received_at?: string
          signature_verified?: boolean
        }
        Update: {
          event_type?: string
          id?: string
          payload?: NonNullable<Json>
          payment_intent_id?: string | null
          processed_at?: string | null
          processing_error?: string | null
          processing_status?: string
          provider_code?: string
          provider_event_id?: string
          received_at?: string
          signature_verified?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "trine_payment_events_payment_intent_id_fkey"
            columns: ["payment_intent_id"]
            isOneToOne: false
            referencedRelation: "trine_payment_intents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trine_payment_events_provider_code_fkey"
            columns: ["provider_code"]
            isOneToOne: false
            referencedRelation: "trine_payment_providers"
            referencedColumns: ["code"]
          },
        ]
      }
      trine_payment_intents: {
        Row: {
          amount: number
          client_reference: string
          created_at: string
          currency: string
          description: string | null
          expires_at: string | null
          failure_code: string | null
          failure_message: string | null
          id: string
          idempotency_key: string
          provider_code: string
          provider_metadata: NonNullable<Json>
          provider_reference: string | null
          return_url: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          client_reference: string
          created_at?: string
          currency: string
          description?: string | null
          expires_at?: string | null
          failure_code?: string | null
          failure_message?: string | null
          id?: string
          idempotency_key: string
          provider_code: string
          provider_metadata?: NonNullable<Json>
          provider_reference?: string | null
          return_url?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          client_reference?: string
          created_at?: string
          currency?: string
          description?: string | null
          expires_at?: string | null
          failure_code?: string | null
          failure_message?: string | null
          id?: string
          idempotency_key?: string
          provider_code?: string
          provider_metadata?: NonNullable<Json>
          provider_reference?: string | null
          return_url?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trine_payment_intents_provider_code_fkey"
            columns: ["provider_code"]
            isOneToOne: false
            referencedRelation: "trine_payment_providers"
            referencedColumns: ["code"]
          },
        ]
      }
      trine_payment_providers: {
        Row: {
          capabilities: string[]
          code: string
          created_at: string
          display_name: string
          enabled: boolean
          environment: string
          live_approved: boolean
          provider_type: string
          public_config: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capabilities?: string[]
          code: string
          created_at?: string
          display_name: string
          enabled?: boolean
          environment?: string
          live_approved?: boolean
          provider_type: string
          public_config?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          capabilities?: string[]
          code?: string
          created_at?: string
          display_name?: string
          enabled?: boolean
          environment?: string
          live_approved?: boolean
          provider_type?: string
          public_config?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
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
          idempotency_key: string | null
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
          idempotency_key?: string | null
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
          idempotency_key?: string | null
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
      approve_milestone_release: {
        Args: { _milestone_id: string }
        Returns: number
      }
      auto_approve_payment_milestones: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      auto_release_submitted_milestones: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cancel_design_contest: {
        Args: { _client_id: string; _contest_id: string }
        Returns: undefined
      }
      choose_design_contest_winner: {
        Args: {
          _client_id: string
          _contest_id: string
          _submission_id: string
        }
        Returns: Json
      }
      claim_paymob_topup_intention: {
        Args: {
          _amount_egp_piasters: number
          _amount_usd: number
          _idempotency_key: string
          _user_id: string
        }
        Returns: Json
      }
      claim_transactional_emails: {
        Args: { _batch_size?: number }
        Returns: {
          attempts: number
          body: string | null
          created_at: string
          id: number
          last_error: string | null
          link: string | null
          next_attempt_at: string
          notification_id: string
          sent_at: string | null
          status: string
          title: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "email_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      complete_mutual_contract_cancellation: {
        Args: { _actor_id: string; _cancellation_id: string }
        Returns: number
      }
      complete_paymob_topup: {
        Args: {
          _amount_egp_piasters: number
          _currency: string
          _merchant_order_id: string
          _paymob_order_id: number
          _transaction_id: string
        }
        Returns: boolean
      }
      consume_trine_ai_credits: { Args: { p_credits: number }; Returns: Json }
      create_design_contest: {
        Args: {
          _brief: string
          _category: string
          _client_id: string
          _deadline: string
          _prize: number
          _title: string
        }
        Returns: string
      }
      create_gig_order: {
        Args: { _client_id: string; _gig_id: string; _tier: string }
        Returns: Json
      }
      fail_paymob_topup: {
        Args: {
          _amount_egp_piasters: number
          _currency: string
          _merchant_order_id: string
          _paymob_order_id: number
          _transaction_id: string
        }
        Returns: boolean
      }
      fund_milestone_from_wallet: {
        Args: { _milestone_id: string }
        Returns: {
          client_fee: number
          escrow_amount: number
          total_charge: number
        }[]
      }
      get_freelancer_fee_rate: { Args: { _user_id: string }; Returns: number }
      get_freelancer_level: { Args: { _user_id: string }; Returns: number }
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
      open_milestone_dispute: {
        Args: { _milestone_id: string; _reason: string }
        Returns: string
      }
      refund_trine_ai_credits: {
        Args: { _user_id: string; p_credits: number }
        Returns: undefined
      }
      refund_trine_ai_credits_for_user: {
        Args: { p_credits: number; p_user_id: string }
        Returns: undefined
      }
      request_milestone_changes: {
        Args: { _feedback: string; _milestone_id: string }
        Returns: boolean
      }
      request_withdrawal: {
        Args: {
          _amount: number
          _idempotency_key: string
          _payout_method_id: string
        }
        Returns: {
          fee: number
          requested_amount: number
          withdrawal_id: string
          withdrawal_reference: string
        }[]
      }
      resolve_milestone_dispute: {
        Args: {
          _admin_id: string
          _decision: string
          _dispute_id: string
          _refund_client_fee: boolean
          _resolution_note: string
        }
        Returns: Json
      }
      respond_invitation: {
        Args: { _accept: boolean; _invitation_id: string }
        Returns: {
          contract_id: string
          job_id: string
        }[]
      }
      submit_design_contest_entry: {
        Args: {
          _contest_id: string
          _description: string
          _freelancer_id: string
          _title: string
          _work_url: string
        }
        Returns: string
      }
      submit_milestone_work: {
        Args: {
          _files?: Json
          _links?: string[]
          _milestone_id: string
          _note: string
        }
        Returns: string
      }
      trine_ensure_wallet_opening_balance: {
        Args: {
          _available: number
          _created_by: string
          _currency: string
          _in_escrow: number
          _user_id: string
        }
        Returns: undefined
      }
      trine_fund_milestone: {
        Args: { _actor_id: string; _milestone_id: string }
        Returns: number
      }
      trine_post_ledger_journal: {
        Args: { _journal_id: string }
        Returns: boolean
      }
      trine_release_milestone: {
        Args: { _actor_id: string; _milestone_id: string }
        Returns: number
      }
      trine_request_withdrawal: {
        Args: {
          _amount: number
          _currency: string
          _idempotency_key: string
          _payout_method_id: string
          _user_id: string
        }
        Returns: {
          was_replayed: boolean
          withdrawal_id: string
          withdrawal_reference: string
        }[]
      }
      update_my_proposal: {
        Args: {
          _bid_amount: number
          _cover_letter: string
          _delivery_days: number
          _proposal_id: string
        }
        Returns: Json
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
        | "commission_refund"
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
        "commission_refund",
      ],
      verification_status: ["unverified", "pending", "verified", "rejected"],
      withdrawal_status: ["pending", "processing", "completed", "rejected"],
    },
  },
} as const
