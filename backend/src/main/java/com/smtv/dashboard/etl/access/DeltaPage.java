package com.smtv.dashboard.etl.access;

import com.microsoft.graph.models.DriveItem;
import java.util.List;

public record DeltaPage(List<DriveItem> items, String nextLink, String deltaLink) {}
