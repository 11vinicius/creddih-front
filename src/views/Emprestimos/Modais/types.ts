export interface ClienteResumo {
  id?: number
  nome_completo?: string
  email?: string
  cpf?: string
  telefone_1?: string | null
  telefone_2?: string | null
  celular?: string | null
  whatsapp?: string | null
  telefone?: string | null
  selfie_cliente?: string | null
}

export interface ParcelaResumo {
  id: number
  emprestimo_id?: number
  numero?: number
  numero_parcela?: number
  vencimento?: string
  valor?: string | number
  valor_pago?: string | number | null
  desconto?: string | number | null
  status?: string
  pago_em?: string | null
  data_pagamento?: string | null
  saldo_restante?: string | number | null
}

export interface Emprestimo {
  id: number
  cliente_id: number
  cliente?: ClienteResumo | null
  valor_principal: string | number
  taxa_juros_mensal: string | number
  multa_percentual?: string | number | null
  mora_diaria_percentual?: string | number | null
  mora_minima?: string | number | null
  carencia_dias?: number | null
  teto_divida?: string | number | null
  quantidade_parcelas: number
  periodicidade: string
  tipo_cobranca_diaria?: string | null
  dias_cobranca?: Array<number | string> | string | null
  tipo_calculo: string
  data_contratacao: string
  primeiro_vencimento: string
  taxa_abertura: string | number
  valor_parcela: string | number
  valor_total: string | number
  status: string
  observacoes?: string | null
  created_at?: string
  parcelas?: ParcelaResumo[]
  pix_cobrador?: string | null
  chave_pix_cobrador?: string | null
  telefone_cobranca?: string | null
  whatsapp_cliente?: string | null
  cobrador?: {
    pix?: string | null
    chave_pix?: string | null
    whatsapp?: string | null
    telefone?: string | null
  } | null
}

export interface TelefoneOpcaoWhatsApp {
  chave: string
  label: string
  numero: string
}

export interface VariavelTemplateWhatsApp {
  key: string
  label: string
  token: string
}

export interface FormReparcelarState {
  quantidade_parcelas: number
  primeiro_vencimento: string
  periodicidade: 'diario' | 'semanal' | 'quinzenal' | 'mensal'
  tipo_cobranca_diaria: 'seg_sex' | 'seg_sab' | 'todos_os_dias' | 'personalizado'
  dias_cobranca: number[]
  tipo_calculo: 'price' | 'simples'
  taxa_juros_mensal: number
  valor_acrescimo: number
  valor_desconto: number
  valor_entrada: number
  data_entrada: string
  observacoes: string
}

export type ModoBaixaParcela = 'normal' | 'desconto'