<script setup lang="ts">
import { ref } from 'vue'
import { isAxiosError } from 'axios'
import { useRoute, useRouter } from 'vue-router'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group'
import { useFormValidation } from '@/composables/useFormValidation'
import { EyeCloseIcon, EyeIcon } from '@/icons/layout'
import { api, clearAuth } from '@/services/api'
import { validateSignIn, type SignInFormData } from './schema'

const router = useRouter()
const route = useRoute()

const showPassword = ref(false)
const loginError = ref('')

const { values, errorOf, touch, handleSubmit, isSubmitting } =
  useFormValidation<SignInFormData>(
    { email: '', password: '', keepLoggedIn: false },
    validateSignIn,
  )

const onSubmit = handleSubmit(async () => {
  loginError.value = ''

  try {
    const { data } = await api.post('/auth/login', {
      email: values.email,
      password: values.password,
    })

    // Limpa tokens antigos antes de gravar o novo
    clearAuth()

    const storage = values.keepLoggedIn ? localStorage : sessionStorage
    storage.setItem('access_token', data.access_token)
    storage.setItem('user', JSON.stringify(data.user))

    // Respeita o ?redirect=... se existir, caso contrário vai para /
    const redirectPath =
      typeof route.query.redirect === 'string' &&
      route.query.redirect.startsWith('/')
        ? route.query.redirect
        : '/'

    await router.push(redirectPath)
  } catch (error) {
    if (isAxiosError(error)) {
      loginError.value =
        error.response?.data?.message || 'E-mail ou senha inválidos.'
    } else {
      loginError.value = 'Erro ao conectar com o servidor. Tente novamente.'
    }
  }
})
</script>

<template>
  <div class="flex w-full flex-1 flex-col lg:w-1/2">
    <div class="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
      <div class="mb-12 flex max-w-xs flex-col items-center lg:hidden">
        <img width="236" height="50" src="/images/logo/logo.png" alt="Logo" />
      </div>

      <form class="space-y-5" novalidate @submit="onSubmit">
        <Field :data-invalid="Boolean(errorOf('email'))">
          <FieldLabel class="mb-1.5 block">
            Email <span class="text-red-500">*</span>
          </FieldLabel>
          <Input
            v-model="values.email"
            type="email"
            placeholder="info@gmail.com"
            :aria-invalid="errorOf('email') ? 'true' : undefined"
            @blur="touch('email')"
          />
          <FieldError :errors="[{ message: errorOf('email') }]" />
        </Field>

        <Field :data-invalid="Boolean(errorOf('password'))">
          <FieldLabel class="mb-1.5 block">
            Password <span class="text-red-500">*</span>
          </FieldLabel>
          <InputGroup>
            <InputGroupInput
              v-model="values.password"
              :type="showPassword ? 'text' : 'password'"
              placeholder="Enter your password"
              :aria-invalid="errorOf('password') ? 'true' : undefined"
              @blur="touch('password')"
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                size="icon-xs"
                :aria-label="showPassword ? 'Hide password' : 'Show password'"
                class="text-gray-500 dark:text-gray-400"
                @click="showPassword = !showPassword"
              >
                <EyeIcon v-if="showPassword" class="fill-current" />
                <EyeCloseIcon v-else class="fill-current" />
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
          <FieldError :errors="[{ message: errorOf('password') }]" />
        </Field>

        <div class="flex items-center justify-between">
          <Field orientation="horizontal" class="w-auto items-center gap-3">
            <Checkbox
              id="keep-logged-in"
              :model-value="values.keepLoggedIn"
              @update:model-value="values.keepLoggedIn = Boolean($event)"
            />
          </Field>
        </div>

        <p v-if="loginError" class="text-sm text-red-500">
          {{ loginError }}
        </p>

        <div>
          <Button
            class="w-full"
            size="lg"
            type="submit"
            :disabled="isSubmitting"
          >
            {{ isSubmitting ? 'Carregando ...' : 'Entrar' }}
          </Button>
        </div>
      </form>
    </div>
  </div>
</template>