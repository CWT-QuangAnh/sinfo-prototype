package com.smtv.dashboard.etl.controller.dto;

import jakarta.validation.constraints.Size;

public record RescanRequest(@Size(max = 500) String reason) {}
