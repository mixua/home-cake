variable "project" {
  description = "Ідентифікатор окремого проєкту Google Cloud"
  type        = string
}

variable "billing_account" {
  description = "Номер платіжного акаунта, вигляд XXXXXX-XXXXXX-XXXXXX"
  type        = string
}

variable "region" {
  description = "Регіон у ЄС"
  type        = string
  default     = "europe-west1"
}

variable "site_origin" {
  description = "Адреса сайту без шляху"
  type        = string
  default     = "https://cake.mixua.net"
}

variable "telegram_chat_id" {
  description = "Номер закритої групи, від’ємне число"
  type        = string
  validation {
    condition     = can(regex("^-[0-9]+$", var.telegram_chat_id))
    error_message = "Номер групи починається з мінуса."
  }
}

variable "github_repository_id" {
  description = "Числовий номер репозиторію: на відміну від назви, його не можна перехопити"
  type        = string
  validation {
    condition     = can(regex("^[0-9]+$", var.github_repository_id))
    error_message = "Потрібне число, а не назва."
  }
}

variable "alert_email" {
  description = "Пошта для сповіщень про збої"
  type        = string
}

variable "monthly_budget" {
  description = "Сума для попередження про витрати, у валюті платіжного акаунта"
  type        = number
  default     = 5
}

variable "launch" {
  description = "Створити сервіс. Вмикати, коли обидва секрети вже мають значення"
  type        = bool
  default     = false
}
