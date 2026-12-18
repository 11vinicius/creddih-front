import { isEmail } from '@/composables/useFormValidation'

export interface SignInFormData {
  email: string
  password: string
  keepLoggedIn?: boolean
}

export const validateSignIn = (data: SignInFormData) => {
  const errors: Partial<Record<keyof SignInFormData, string>> = {}

  if (!data.email.trim()) errors.email = 'Campo e-mail obrigatório'
  else if (!isEmail(data.email.trim())) errors.email = 'Digite um e-mail válido'

  if (!data.password) errors.password = 'Campo senha obrigatório'

  return errors
}
