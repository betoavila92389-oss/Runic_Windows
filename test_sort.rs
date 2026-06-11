fn main() {
    let mut songs = vec!["...Y al final", "A song", "B song", "Z song", ".A song"];
    songs.sort_by(|a, b| a.to_lowercase().cmp(&b.to_lowercase()));
    println!("{:?}", songs);
}
