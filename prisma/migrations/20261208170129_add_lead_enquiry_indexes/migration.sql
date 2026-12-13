-- CreateIndex
CREATE INDEX "leads_email_idx" ON "leads"("email");

-- CreateIndex
CREATE INDEX "leads_source_enquiryDate_idx" ON "leads"("source", "enquiryDate");
