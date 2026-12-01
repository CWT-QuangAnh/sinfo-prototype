package com.smtv.dashboard.common.exception;

public class ResourceNotFoundException extends BusinessException {
    public ResourceNotFoundException(String resource, Object id) {
        super("RESOURCE_NOT_FOUND",
              "error.resource.not_found",
              resource + " not found: " + id);
    }
}
