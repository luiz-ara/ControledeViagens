import { AxiosError } from 'axios';

/**
 * Interface para representar erros de API com resposta estruturada
 */
export interface ApiErrorResponse {
  message: string;
  [key: string]: unknown;
}

/**
 * Função auxiliar para extrair mensagens de erro de AxiosError
 * @param error O erro capturado
 * @param defaultMessage Mensagem padrão caso não seja possível extrair do erro
 * @returns Mensagem de erro formatada
 */
export function getErrorMessage(error: unknown, defaultMessage: string = 'An error occurred'): string {
  // Se for um Error padrão
  if (error instanceof Error) {
    return error.message;
  }
  
  // Se for um AxiosError com resposta
  if (isAxiosError(error)) {
    if (error.response?.data?.message && typeof error.response.data.message === 'string') {
      return error.response.data.message;
    }
    if (error.message) {
      return error.message;
    }
  }
  
  // Caso padrão
  return defaultMessage;
}

/**
 * Type guard para verificar se um erro é um AxiosError
 */
export function isAxiosError(error: unknown): error is AxiosError<ApiErrorResponse> {
  return (
    typeof error === 'object' && 
    error !== null && 
    'isAxiosError' in error && 
    (error as { isAxiosError: boolean }).isAxiosError === true
  );
}