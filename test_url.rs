fn clean_youtube_url(url: &str) -> String {
    if url.contains("watch?v=") || url.contains("music.youtube.com/watch?v=") {
        if let Some(v_pos) = url.find("v=") {
            let start = &url[v_pos..];
            let end = start.find('&').unwrap_or(start.len());
            let video_id = &start[2..end];
            if url.contains("music.youtube.com") {
                return format!("https://music.youtube.com/watch?v={}", video_id);
            } else {
                return format!("https://www.youtube.com/watch?v={}", video_id);
            }
        }
    }
    url.to_string()
}
fn main() {
    println!("{}", clean_youtube_url("https://www.youtube.com/watch?v=RGlIdPb7QTA&list=RDRGlIdPb7QTA&start_radio=1"));
}
