// src/components/Admin/AdminPropertyTable.js
import { useMemo } from "react";
import { Button, Chip, Tooltip } from "@mui/material";
import { DataGrid } from "@mui/x-data-grid";
import {
  LISTING_STATUS,
  LISTING_STATUS_LABELS,
  LISTING_STATUS_COLORS,
  SUSPENDED_APPROVE_HINT,
  isListingStatus,
  canApprove,
  canReject,
} from "../listingStatus";
import { posterLabel, posterName, sourceLabel } from "../poster";
import { waitingLabel } from "../waiting";
import "./AdminPropertyTable.css";

const formatWhen = (value) =>
  new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

export default function AdminPropertyTable({
  data,
  page,
  rowsPerPage,
  setPage,
  setRowsPerPage,
  handleApprove,
  handleOpenReject,
  approveMutation,
  rejectMutation,
  onRowClick,
  selectionModel,
  onSelectionModelChange,
}) {
  const rows = data?.data || [];

  const columns = useMemo(() => [
    {
      field: "title",
      headerName: "Title",
      flex: 1,
      minWidth: 180,
      // A pending listing that was reviewed before and then edited: the
      // reviewer should know it isn't new.
      renderCell: ({ value, row }) => (
        <span className="admin-title-cell">
          <span className="admin-title-cell__text" title={value}>{value}</span>
          {row.status === LISTING_STATUS.PENDING && row.lastEditedAt && (
            <Tooltip title={`Edited ${new Date(row.lastEditedAt).toLocaleString()} after an earlier review`}>
              <Chip size="small" label="Edited" color="info" variant="outlined" />
            </Tooltip>
          )}
        </span>
      ),
    },

    {
      field: "postedBy",
      headerName: "Posted by",
      flex: 1,
      minWidth: 150,
      sortable: false,
      valueGetter: (value, row) => `${posterLabel(row)} · ${posterName(row)}`
    },

    {
      field: "source",
      headerName: "Source",
      width: 90,
      sortable: false,
      valueGetter: (value, row) => sourceLabel(row)
    },

    {
      field: "location",
      headerName: "Location",
      flex: 1,
      minWidth: 130,
      valueGetter: (value, row) => `${row?.city || ""}, ${row?.locality || ""}`
    },

    { field: "propertyType", headerName: "Type", flex: 1, minWidth: 110 },

    {
      field: "price",
      headerName: "Price",
      flex: 1,
      minWidth: 105,
      valueGetter: (value, row) =>
        row?.price
          ? Number(row.price).toLocaleString("en-IN")
          : "N/A"
    },

    {
      field: "status",
      headerName: "Status",
      flex: 1,
      minWidth: 105,
      renderCell: ({ value }) => (
        <Chip
          size="small"
          label={LISTING_STATUS_LABELS[value] ?? value}
          color={LISTING_STATUS_COLORS[value] ?? "default"}
          variant="outlined"
        />
      ),
    },

    {
      field: "submittedAt",
      headerName: "Submitted",
      flex: 1,
      minWidth: 165,
      // For an edited listing this is when it was resubmitted, not first posted
      valueGetter: (value, row) =>
        row?.submittedAt
          ? formatWhen(row.submittedAt)
          : "N/A",
      renderCell: ({ value, row }) => {
        const waiting = row.status === LISTING_STATUS.PENDING ? waitingLabel(row.submittedAt) : null;
        return (
          <span className="admin-submitted-cell">
            <span>{value}</span>
            {waiting && <span className="admin-submitted-cell__waiting">{waiting}</span>}
          </span>
        );
      },
    },

    {
      field: "reviewedAt",
      headerName: "Reviewed",
      flex: 1,
      minWidth: 165,
      valueGetter: (value, row) =>
        row?.reviewedAt
          ? formatWhen(row.reviewedAt)
          : "-"
    },

    {
      field: "actions",
      headerName: "Actions",
      width: 210,
      sortable: false,
      renderCell: (params) => {
        const prop = params.row;

        // Mutations are shared across the whole table (one useMutation per
        // action), so scope pending/disabled state to the row actually being
        // mutated via `.variables` (the arg passed to .mutate(...)) rather
        // than disabling every row while any one row is in flight.
        const isApprovingThis =
          approveMutation.isPending && approveMutation.variables?.id === prop._id;
        const isRejectingThis =
          rejectMutation.isPending && rejectMutation.variables?.id === prop._id;

        return (
          <>
            <Tooltip title={prop.status === LISTING_STATUS.SUSPENDED ? SUSPENDED_APPROVE_HINT : ""}>
              {/* span: a disabled button can't trigger its tooltip */}
              <span>
                <Button
                  variant="contained"
                  size="small"
                  disabled={!canApprove(prop.status) || isApprovingThis}
                  onClick={(e) => {
                    e.stopPropagation();
                    // The version this row shows: the server refuses if the
                    // listing was edited after the table loaded.
                    handleApprove(prop._id, prop.contentVersion ?? 0);
                  }}
                  sx={{ mr: 1 }}
                >
                  {isApprovingThis ? "Approving…" : "Approve"}
                </Button>
              </span>
            </Tooltip>

            <Button
              variant="outlined"
              color="error"
              size="small"
              disabled={!canReject(prop.status) || isRejectingThis}
              onClick={(e) => {
                e.stopPropagation();
                handleOpenReject(prop._id, prop.contentVersion ?? 0);
              }}
            >
              {isRejectingThis ? "Rejecting…" : "Reject"}
            </Button>
          </>
        );
      }
    }
  ], [handleApprove, handleOpenReject, approveMutation, rejectMutation]);

  if (!data) return <p style={{ padding: 20 }}>No data</p>;

  return (
    <DataGrid
      className="admin-grid"
      rowHeight={60}
      columnBufferPx={2000} // keep the sticky Actions column rendered while scrolling sideways
      disableRowSelectionOnClick
      // Nothing to show there while every listing still waits for a decision
      columnVisibilityModel={{ reviewedAt: rows.some((row) => row.reviewedAt) }}
      rows={rows}
      columns={columns}
      getRowId={(row) => row._id}
      rowCount={data?.total || 0}
      paginationMode="server"
      paginationModel={{ page, pageSize: rowsPerPage }}
      onPaginationModelChange={(model) => {
        setPage(model.page);
        setRowsPerPage(model.pageSize);
      }}
      pageSizeOptions={[10, 20, 50, 100]}
      checkboxSelection
      // "Select all" otherwise reports { type: "exclude", ids: [] } ("all but
      // none"), which the bulk bar reads as 0 selected; list the ids instead.
      disableRowSelectionExcludeModel
      rowSelectionModel={selectionModel}
      onRowSelectionModelChange={onSelectionModelChange}
      // admin-row-pending / -approved / -rejected / -suspended (AdminPropertyTable.css);
      // prefixed because route CSS stays loaded across the whole SPA.
      getRowClassName={(params) => (isListingStatus(params.row.status) ? `admin-row-${params.row.status}` : "")}
      onRowClick={(params) => onRowClick(params.row)}
      autoHeight
    />
  );
}
