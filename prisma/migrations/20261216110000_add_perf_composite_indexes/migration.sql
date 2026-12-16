-- CreateIndex
CREATE INDEX "clients_archivedAt_status_startDate_idx" ON "clients"("archivedAt", "status", "startDate");

-- CreateIndex
CREATE INDEX "expenses_expenseDate_idx" ON "expenses"("expenseDate");

-- CreateIndex
CREATE INDEX "invoices_archivedAt_status_invoiceDate_idx" ON "invoices"("archivedAt", "status", "invoiceDate");

-- CreateIndex
CREATE INDEX "leads_archivedAt_status_enquiryDate_idx" ON "leads"("archivedAt", "status", "enquiryDate");

-- CreateIndex
CREATE INDEX "payments_paymentDate_idx" ON "payments"("paymentDate");

-- CreateIndex
CREATE INDEX "projects_archivedAt_status_dueDate_idx" ON "projects"("archivedAt", "status", "dueDate");

-- CreateIndex
CREATE INDEX "tasks_archivedAt_status_dueDate_idx" ON "tasks"("archivedAt", "status", "dueDate");
