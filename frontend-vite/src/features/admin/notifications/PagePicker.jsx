// Which page a notification opens: a page of the site, a live project found by
// name, or any path typed by hand. value is the path ("/properties");
// onChange(path, photo) also gives a chosen project's cover photo.
import { useState } from "react";
import { Autocomplete, TextField } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import API from "../../../api/api";
import { useDebounce } from "../../../hooks/useDebounceHook";

const PAGES = [
  { label: "Home", link: "/" },
  { label: "All properties", link: "/properties" },
  { label: "For sale", link: "/properties?intent=buy" },
  { label: "For rent", link: "/properties?intent=rent" },
  { label: "Compare", link: "/compare" },
].map((page) => ({ ...page, group: "Pages" }));

const nameOf = (option) => (typeof option === "string" ? option : option.label);

export default function PagePicker({ value, error, onChange }) {
  const [text, setText] = useState(() => PAGES.find(({ link }) => link === value)?.label ?? value);
  const search = useDebounce(text.trim(), 300);
  const isName = search.length >= 2 && !search.startsWith("/") && !PAGES.some(({ label }) => label === search);

  const { data: projects = [], isFetching } = useQuery({
    queryKey: ["adminPagePicker", search],
    queryFn: async () => (await API.get("/api/admin/properties", { params: { search, status: "approved", limit: 8 } })).data.data,
    enabled: isName,
    staleTime: 60_000,
  });

  const options = [
    ...PAGES,
    ...(isName ? projects : []).map((p) => ({
      group: "Projects",
      link: `/property/${p._id}`,
      photo: p.coverImage?.thumbnail || p.coverImage?.url,
      label: [p.title, p.locality, p.city].filter(Boolean).join(", "),
    })),
  ];

  return (
    <Autocomplete
      freeSolo
      options={options}
      groupBy={({ group }) => group}
      getOptionLabel={nameOf}
      getOptionKey={(option) => option.link ?? option}
      loading={isFetching}
      // The server already searched the projects, also by developer and place
      filterOptions={(all) => all.filter((o) => o.group === "Projects" || !isName || nameOf(o).toLowerCase().includes(search.toLowerCase()))}
      inputValue={text}
      onInputChange={(_, next, reason) => {
        setText(next);
        if (reason !== "reset") onChange(next.trim());
      }}
      onChange={(_, option) => option?.link && onChange(option.link, option.photo)}
      renderInput={(params) => (
        <TextField
          {...params}
          label="Page to open"
          required
          error={error}
          helperText={
            error
              ? "Choose a page or project from the list, or type a path that starts with /"
              : `Opens ${value}. Type a project's name to find it.`
          }
        />
      )}
    />
  );
}
