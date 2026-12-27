# Хостинг бота замовлень у Google Cloud. Порядок дій: ../README.md
# Значень секретів тут немає навмисно: інакше вони потрапили б у стан Terraform.
terraform {
  required_version = "~> 1.17"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 8.12"
    }
  }
  backend "gcs" {} # назву кошика вказуємо під час terraform init
}

provider "google" {
  project               = var.project
  region                = var.region
  billing_project       = var.project
  user_project_override = true
}

locals {
  secrets = toset(["telegram", "turnstile"])
}

resource "google_project_service" "api" {
  for_each = toset([
    "artifactregistry.googleapis.com", "billingbudgets.googleapis.com", "iam.googleapis.com", "iamcredentials.googleapis.com",
    "logging.googleapis.com", "monitoring.googleapis.com", "run.googleapis.com", "secretmanager.googleapis.com", "sts.googleapis.com",
  ])
  service            = each.key
  disable_on_destroy = false
}

# ---- Секрети: лише порожні сховища, значення вписує власник
resource "google_secret_manager_secret" "bot" {
  for_each  = local.secrets
  secret_id = "bot-${each.key}"
  replication {
    auto {}
  }
  depends_on = [google_project_service.api]
}

# ---- Обліковий запис сервісу: вміє тільки читати ці два секрети
resource "google_service_account" "bot" {
  account_id   = "order-bot"
  display_name = "Бот замовлень"
  depends_on   = [google_project_service.api]
}

resource "google_secret_manager_secret_iam_member" "bot" {
  for_each  = google_secret_manager_secret.bot
  secret_id = each.value.id
  role      = "roles/secretmanager.secretAccessor"
  member    = google_service_account.bot.member
}

resource "google_artifact_registry_repository" "bot" {
  repository_id = "bot"
  location      = var.region
  format        = "DOCKER"
  docker_config {
    immutable_tags = true
  }
  cleanup_policies {
    id     = "keep-last"
    action = "KEEP"
    most_recent_versions {
      keep_count = 5
    }
  }
  cleanup_policies {
    id     = "delete-old"
    action = "DELETE"
    condition {
      older_than = "2592000s"
    }
  }
  depends_on = [google_project_service.api]
}

# ---- Сервіс. Створюємо, коли секрети вже мають значення (launch = true)
resource "google_cloud_run_v2_service" "bot" {
  count               = var.launch ? 1 : 0
  name                = "order-bot"
  location            = var.region
  deletion_protection = false

  template {
    service_account                  = google_service_account.bot.email
    timeout                          = "30s"
    max_instance_request_concurrency = 20
    scaling {
      min_instance_count = 0
      max_instance_count = 1 # межі запитів рахуються в пам’яті одного екземпляра, а рахунок не росте
    }
    containers {
      image = "us-docker.pkg.dev/cloudrun/container/hello" # заглушка до першого викладання з GitHub
      resources {
        limits            = { cpu = "1", memory = "256Mi" }
        cpu_idle          = true
        startup_cpu_boost = false
      }
      startup_probe {
        http_get {
          path = "/health"
        }
      }
      env {
        name  = "SITE_ORIGIN"
        value = var.site_origin
      }
      env {
        name  = "TELEGRAM_CHAT_ID"
        value = var.telegram_chat_id
      }
      env {
        name  = "PROXY_HOPS" # адресу відвідувача дописує один проксі Google
        value = "1"
      }
      dynamic "env" {
        for_each = { TELEGRAM_TOKEN_FILE = "telegram", TURNSTILE_SECRET_FILE = "turnstile" }
        content {
          name  = env.key
          value = "/secrets/${env.value}/value"
        }
      }
      dynamic "volume_mounts" {
        for_each = local.secrets
        content {
          name       = volume_mounts.key
          mount_path = "/secrets/${volume_mounts.key}"
        }
      }
    }
    dynamic "volumes" {
      for_each = local.secrets
      content {
        name = volumes.key
        secret {
          secret = google_secret_manager_secret.bot[volumes.key].secret_id
          items {
            version = "latest"
            path    = "value"
          }
        }
      }
    }
  }

  lifecycle {
    ignore_changes = [template[0].containers[0].image, client, client_version] # образ викладає GitHub
  }
  depends_on = [google_secret_manager_secret_iam_member.bot]
}

# Форму надсилають відвідувачі сайту, тому сервіс відкритий; захист усередині сервісу
resource "google_cloud_run_v2_service_iam_member" "public" {
  count    = var.launch ? 1 : 0
  name     = google_cloud_run_v2_service.bot[0].name
  location = var.region
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# ---- Викладання з GitHub без постійних ключів: лише гілка main і середовище bot цього репозиторію
resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "github"
  depends_on                = [google_project_service.api]
}

resource "google_iam_workload_identity_pool_provider" "github" {
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "github"
  attribute_mapping = {
    "google.subject"          = "assertion.sub"
    "attribute.repository_id" = "assertion.repository_id"
  }
  attribute_condition = "assertion.repository_id == '${var.github_repository_id}' && assertion.ref == 'refs/heads/main' && assertion.environment == 'bot'"
  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

resource "google_service_account" "deploy" {
  account_id   = "order-bot-deploy"
  display_name = "Викладання бота з GitHub"
  depends_on   = [google_project_service.api]
}

resource "google_service_account_iam_member" "github" {
  service_account_id = google_service_account.deploy.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository_id/${var.github_repository_id}"
}

resource "google_artifact_registry_repository_iam_member" "deploy" {
  repository = google_artifact_registry_repository.bot.name
  location   = var.region
  role       = "roles/artifactregistry.writer"
  member     = google_service_account.deploy.member
}

resource "google_service_account_iam_member" "deploy" {
  service_account_id = google_service_account.bot.name
  role               = "roles/iam.serviceAccountUser"
  member             = google_service_account.deploy.member
}

resource "google_cloud_run_v2_service_iam_member" "deploy" {
  count    = var.launch ? 1 : 0
  name     = google_cloud_run_v2_service.bot[0].name
  location = var.region
  role     = "roles/run.developer"
  member   = google_service_account.deploy.member
}

# ---- Нагляд
# Хто й коли читав секрети
resource "google_project_iam_audit_config" "secrets" {
  project = var.project
  service = "secretmanager.googleapis.com"
  audit_log_config {
    log_type = "DATA_READ"
  }
}

# Журнал запитів Google містить IP відвідувачів. Він нам не потрібен, тому не зберігаємо.
resource "google_logging_project_exclusion" "requests" {
  name       = "no-visitor-ip"
  filter     = "resource.type=\"cloud_run_revision\" AND log_id(\"run.googleapis.com/requests\")"
  depends_on = [google_project_service.api]
}

resource "google_monitoring_notification_channel" "email" {
  display_name = "Власник бота"
  type         = "email"
  labels       = { email_address = var.alert_email }
  depends_on   = [google_project_service.api]
}

resource "google_monitoring_alert_policy" "errors" {
  display_name = "Бот замовлень: помилка"
  combiner     = "OR"
  conditions {
    display_name = "Помилка в журналі"
    condition_matched_log {
      filter = "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"order-bot\" AND severity>=ERROR"
    }
  }
  alert_strategy {
    notification_rate_limit {
      period = "3600s"
    }
    auto_close = "86400s"
  }
  documentation {
    content = "Замовлення й далі приходять на пошту. Що робити: bot/README.md, розділ «Якщо щось сталося»."
  }
  notification_channels = [google_monitoring_notification_channel.email.id]
}

data "google_project" "this" {
  depends_on = [google_project_service.api]
}

# Попереджає про витрати, але сам нічого не вимикає
resource "google_billing_budget" "bot" {
  billing_account = var.billing_account
  display_name    = "Бот замовлень"
  budget_filter {
    projects = ["projects/${data.google_project.this.number}"]
  }
  amount {
    specified_amount {
      units = tostring(var.monthly_budget)
    }
  }
  threshold_rules {
    threshold_percent = 0.2
  }
  threshold_rules {
    threshold_percent = 1
  }
  depends_on = [google_project_service.api]
}
