output "endpoint" {
  description = "BOT_ENDPOINT для order.js"
  value       = var.launch ? "${google_cloud_run_v2_service.bot[0].uri}/order" : null
}

output "github_variables" {
  description = "Змінні середовища bot у GitHub"
  value = {
    GCP_PROJECT  = var.project
    GCP_REGION   = var.region
    GCP_PROVIDER = google_iam_workload_identity_pool_provider.github.name
    GCP_DEPLOYER = google_service_account.deploy.email
  }
}
